import type { z } from "zod";
import {
  supplierForm,
  type supplierQuery,
} from "@build-control/contracts/reports";
import type { Prisma } from "../../generated/prisma/client.js";
import { CommandError, checkVersion } from "../../common/command.js";
import { projectViewer, type Identity } from "../access/service.js";
import { consolidatedSnapshot } from "./consolidated.js";
import { projectSnapshot } from "./plan.js";
import { libraryMaterial } from "./suggestions.js";

type Query = z.output<typeof supplierQuery>;
const copy = {
  ru: {
    title: "Заявка на поставку материалов",
    consolidated: "Сводная заявка по всем объектам",
    project: "Объект",
    version: "Версия",
    date: "Сохранено",
    zone: "Бишкек",
    labels: {
      category: "Категория",
      material: "Материал",
      quantity: "Количество",
      unit: "Ед. изм.",
    },
  },
  ky: {
    title: "Материалдарды жеткирүүгө өтүнмө",
    consolidated: "Бардык объекттер боюнча жыйынтык өтүнмө",
    project: "Объект",
    version: "Нуска",
    date: "Сакталды",
    zone: "Бишкек",
    labels: {
      category: "Категория",
      material: "Материал",
      quantity: "Саны",
      unit: "Өлчөм бирдиги",
    },
  },
};
const clean = (s: string) =>
  s
    .replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, "—")
    .replace(/[^\s@]+@[^\s@]+/g, "—")
    .replace(/[\u0000-\u001f\ufffe\uffff]/g, " ");

// Called from a tenant-locked command or a single repeatable-read download.
// Project documents never attempt to divide an organization's shared stock.
export async function supplierDocument(
  tx: Prisma.TransactionClient,
  actor: Identity,
  query: Query,
  language: keyof typeof copy,
) {
  const { tenantId, projectId } = query;
  if (!(await projectViewer(tx, actor, tenantId)).director)
    throw new CommandError(403, "FORBIDDEN");
  const local = projectId
    ? await projectSnapshot(tx, { tenantId, projectId })
    : null;
  const summary = local?.summary ?? (await consolidatedSnapshot(tx, tenantId));
  checkVersion(summary.version, query.version);
  const { draft } = summary;
  if (!draft?.current || summary.snapshot !== query.snapshot)
    throw new CommandError(409, "VERSION_CONFLICT");
  const [organization] = await tx.$queryRaw<{ name: string }[]>`
    SELECT name FROM iam_organization WHERE id=${tenantId}::uuid AND is_active`;
  if (!organization) throw new CommandError(403, "FORBIDDEN");
  const categories = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT m.id,c.name FROM catalog_material m JOIN catalog_category c
      ON (c.tenant_id,c.id)=(m.tenant_id,m.category_id)
    WHERE m.tenant_id=${tenantId}::uuid AND m.active
      AND m.id=ANY(${draft.items.map((i) => i.materialId)}::uuid[])`;
  const byId = new Map(categories.map((c) => [c.id, c.name]));
  const rows = draft.items.map((item) => {
    const category = byId.get(item.materialId);
    if (!category) throw new CommandError(409, "VERSION_CONFLICT");
    const ref = libraryMaterial(item)?.section;
    const label =
      ref && (ref.ru === category || ref.ky === category)
        ? ref[language]
        : category;
    return {
      category: clean(label),
      material: clean(
        language === "ky" ? (item.nameKy ?? item.name) : item.name,
      ),
      quantity: item.quantity,
      unit: clean(item.symbol),
    };
  });
  const sort = new Intl.Collator(language + "-KG", { numeric: true });
  rows.sort(
    (a, b) =>
      sort.compare(a.category, b.category) ||
      sort.compare(a.material, b.material),
  );
  const l = copy[language];
  const time = new Intl.DateTimeFormat(language + "-KG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bishkek",
  }).format(new Date(draft.createdAt));
  return supplierForm.parse({
    kind: "REPLENISHMENT",
    language,
    title: l.title,
    organization: clean(organization.name),
    scope: local ? l.project + " · " + clean(local.project) : l.consolidated,
    subtitle:
      l.version +
      " " +
      query.version +
      "   ·   " +
      l.date +
      " " +
      time +
      " (" +
      l.zone +
      ")",
    labels: l.labels,
    rows,
  });
}

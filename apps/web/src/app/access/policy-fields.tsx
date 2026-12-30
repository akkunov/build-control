import {
  actions,
  scopeActions,
  type Delegation,
} from "@build-control/contracts/access";
import { DateField } from "../date-field";
import type { Policy, Resource } from "./access-model";
import { Hint, type Context } from "./parts";
import type { Choices } from "./records";
import { policyWarning } from "./delegation";
import s from "./panel.module.css";

export function blankPolicy(scope: boolean): Policy {
  const common = { effect: "allow", from: "", until: "" } as const;
  if (scope) return { ...common, subject: "scope", action: "approveStructure" };
  return {
    ...common,
    action: "approveDemand",
    subject: "material",
    material: "",
    basis: "",
    unit: "",
    absolute: "",
    percent: "",
    periodStart: "",
    periodEnd: "",
    crossProject: false,
  };
}
function MaterialFields({
  p,
  resource,
  ctx,
  choices,
  update,
}: {
  p: Delegation;
  resource: Resource;
  ctx: Context;
  choices: Choices;
  update: (p: Delegation) => void;
}) {
  const { l, language } = ctx;
  const rows =
    p.subject === "material"
      ? choices.catalog.materials.filter((x) => x.active || x.id === p.material)
      : choices.catalog.categories;
  const units = choices.catalog.units;
  const bases = [
    ...choices.tasks
      .filter(
        (t) =>
          (resource.kind !== "project" || resource.id === t.projectId) &&
          (resource.kind !== "crew" || resource.id === t.crewId),
      )
      .map((t) => ({
        id: t.id,
        label: [
          l.task,
          t.project,
          t.crew,
          (language === "ky" && t.workKy) || t.work,
          t.zone,
          t.segment,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    ...choices.plans
      .filter((t) => resource.kind !== "project" || resource.id === t.projectId)
      .map((t) => ({
        id: t.id,
        label: [
          l.plan,
          ctx.data.resources.find(
            (r) => r.kind === "project" && r.id === t.projectId,
          )?.label,
          (language === "ky" && t.workKy) || t.work,
          t.zone,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
  ];
  const manualMaterial = p.material && !rows.some((x) => x.id === p.material);
  const manualBasis = p.basis && !bases.some((x) => x.id === p.basis);
  return (
    <>
      <label>
        {l.subject}
        <select
          value={p.subject}
          onChange={(e) =>
            update({
              ...p,
              subject: e.target.value === "category" ? "category" : "material",
              material: "",
              unit: "",
            })
          }
        >
          <option value="material">{l.materialName}</option>
          <option value="category">{l.category}</option>
        </select>
      </label>
      <label>
        {p.subject === "material" ? l.materialName : l.category}
        <select
          required
          aria-label={p.subject === "material" ? l.materialName : l.category}
          value={manualMaterial ? "other" : p.material}
          onChange={(e) => {
            const id = e.target.value;
            const item =
              p.subject === "material" &&
              choices.catalog.materials.find((x) => x.id === id);
            const unit = item
              ? units.find((u) => u.id === item.unitId)?.symbol
              : "";
            update({ ...p, material: id, unit: unit ?? "" });
          }}
        >
          <option value="">{l.choose}</option>
          {rows.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name}
            </option>
          ))}
          <option value="other">{l.manual}</option>
        </select>
      </label>
      {manualMaterial && (
        <label>
          {l.material}
          <input
            required
            value={p.material === "other" ? "" : p.material}
            onChange={(e) =>
              update({ ...p, material: e.target.value.trim() || "other" })
            }
          />
        </label>
      )}
      <label>
        {l.base}
        <select
          required
          aria-label={l.base}
          value={manualBasis ? "other" : p.basis}
          onChange={(e) => update({ ...p, basis: e.target.value })}
        >
          <option value="">{l.choose}</option>
          {bases.map((x) => (
            <option value={x.id} key={x.id}>
              {x.label + " · " + x.id.slice(0, 8)}
            </option>
          ))}
          <option value="other">{l.other}</option>
        </select>
      </label>
      {manualBasis && (
        <label>
          {l.basis}
          <input
            required
            value={p.basis === "other" ? "" : p.basis}
            onChange={(e) =>
              update({ ...p, basis: e.target.value.trim() || "other" })
            }
          />
        </label>
      )}
      <label>
        {l.unit}
        <input
          required
          maxLength={64}
          value={p.unit}
          onChange={(e) => update({ ...p, unit: e.target.value })}
        />
      </label>
      {(["absolute", "percent"] as const).map((k) => (
        <label key={k}>
          {l[k]}
          <input
            required
            inputMode="decimal"
            value={p[k]}
            onChange={(e) =>
              update({ ...p, [k]: e.target.value.replace(",", ".") })
            }
          />
        </label>
      ))}
      <label className={s.checkbox}>
        <input
          type="checkbox"
          checked={p.crossProject}
          onChange={(e) => update({ ...p, crossProject: e.target.checked })}
        />
        {l.crossProjectFlag}
      </label>
    </>
  );
}
export function PolicyFields({
  p,
  ctx,
  choices,
  index,
  resource,
  update,
  remove,
}: {
  p: Policy;
  ctx: Context;
  choices: Choices | undefined;
  index: number;
  resource: Resource;
  update: (p: Policy) => void;
  remove: () => void;
}) {
  const { l } = ctx;
  const available =
    p.subject === "scope"
      ? scopeActions
      : actions.filter(
          (a) =>
            a !== "finance" && a !== "deletePosted" && a !== "writeOffOwnLoss",
        );
  return (
    <fieldset className={s.rule}>
      <legend>
        {p.subject === "scope" ? l.scopePolicy : l.policyTitle} · {index + 1}
      </legend>
      <div className={s.fields}>
        <label>
          {l.action}
          <select
            required
            value={p.action}
            onChange={(e) => {
              if (p.subject === "scope") {
                const action = scopeActions.find((a) => a === e.target.value);
                if (action) update({ ...p, action });
              } else {
                const action = actions.find((a) => a === e.target.value);
                if (action) update({ ...p, action });
              }
            }}
          >
            <option value="" disabled>
              {l.choose}
            </option>
            {available.map((a) => (
              <option key={a} value={a}>
                {l[a]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l.effect}
          <select
            value={p.effect}
            onChange={(e) =>
              update({
                ...p,
                effect: e.target.value === "allow" ? "allow" : "deny",
              })
            }
          >
            <option value="allow">
              {p.subject === "scope" ? l.execute : l.allow}
            </option>
            <option value="deny">{l.deny}</option>
          </select>
        </label>
        {p.subject !== "scope" && choices && (
          <MaterialFields {...{ ctx, resource, p, choices, update }} />
        )}
        {(["from", "until", "periodStart", "periodEnd"] as const).map((k) => {
          if (!(k in p)) return null;
          const value =
            k === "from" || k === "until"
              ? p[k]
              : p.subject === "scope"
                ? ""
                : p[k];
          return (
            <label key={k}>
              {l[k]}
              <DateField
                time
                required
                value={value.replace(/Z$/, "")}
                onValue={(iso) =>
                  update({
                    ...p,
                    [k]: iso ? new Date(iso + "Z").toISOString() : "",
                  })
                }
              />
            </label>
          );
        })}
      </div>
      <Hint>{policyWarning(p, l)}</Hint>
      <button type="button" onClick={remove}>
        {l.remove}
      </button>
    </fieldset>
  );
}

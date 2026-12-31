import { access } from "../../login/auth-request";
import type { Supply } from "../supply/use-supply";
import type { Fields } from "../supply/commands";
import {
  positions,
  positionId,
  destinationId,
  resolutions,
  type Operation,
} from "./model";

type Command = Parameters<typeof access.writeTransfers>[0];
export function buildCommand(
  d: Supply,
  op: Operation,
  v: Fields,
  commandKey: string,
): Command {
  const common = {
    tenantId: d.tenantId,
    commandKey,
    document: v.document?.trim() ?? "",
    reason: v.reason?.trim() ?? "",
  };
  const quantity = v.quantity?.trim().replace(",", ".") ?? "",
    confirmed = true;
  if (op.kind === "PREPARE" || op.kind === "REPORT_CASE") {
    const p = positions(d, op).find((x) => positionId(x) === v.source);
    if (!p) throw Error();
    const base = {
      ...common,
      materialId: p.materialId,
      assetId: p.assetId,
      quantity,
      expectedVersion: p.version,
    };
    if (op.kind === "REPORT_CASE") {
      const category = v.category;
      if (
        category !== "DAMAGE" &&
        category !== "SHORTAGE" &&
        category !== "SURPLUS" &&
        category !== "DOCUMENT"
      )
        throw Error();
      return {
        ...base,
        kind: op.kind,
        locationId: p.locationId,
        ...(d.view === "quarantine" &&
        category === "DAMAGE" &&
        p.kind !== "QUARANTINE" &&
        !p.assetId
          ? {
              isolation: { locationId: v.zone ?? "", confirmed: true as const },
            }
          : {}),
        category,
        evidence: v.evidence ?? "",
      };
    }
    const target = p.targets.find((x) => destinationId(x) === v.target);
    if (!target || !target.transit.some((x) => x.id === v.transit))
      throw Error();
    return {
      ...base,
      kind: op.kind,
      fromId: p.locationId,
      targetId: target.id,
      lineId: target.lineId,
      transitId: v.transit ?? "",
      ...(p.kind === "BRIGADE" && p.returnable ? { loanId: v.loan ?? "" } : {}),
      ...(target.brigade && p.kind !== "BRIGADE" && p.returnable
        ? { returnDue: v.due ?? "" }
        : {}),
    };
  }
  if ("move" in op) {
    const base = {
      ...common,
      moveId: op.move.id,
      expectedVersion: op.move.version,
      confirmed: true as const,
    };
    const revision = op.move.checks.length,
      observed = v.observed ?? "";
    if (op.kind === "REPORT_MISMATCH")
      return {
        ...base,
        kind: op.kind,
        revision,
        observed,
        issue: v.issue === "KIT" ? "KIT" : "NUMBER",
      };
    const verify =
      op.move.direction === "RETURN" &&
      op.move.number &&
      (op.kind === "ACCEPT" || op.kind === "ISOLATE");
    if (verify && v.kitComplete !== "true") throw Error();
    const verified = verify
      ? { check: { observed, revision, kitComplete: true as const } }
      : {};
    if (op.kind === "ISOLATE")
      return {
        ...base,
        ...verified,
        kind: op.kind,
        quantity,
        quarantineId: v.target ?? "",
      };
    if (op.kind === "ACCEPT")
      return { ...base, ...verified, kind: op.kind, quantity };
    return { ...base, kind: op.kind };
  }
  if ("record" in op) {
    const base = {
      ...common,
      caseId: op.record.id,
      expectedVersion: op.record.version,
      confirmed: true as const,
    };
    if (op.kind === "ASSIGN_REVIEWER")
      return { ...base, kind: op.kind, reviewerId: v.reviewer ?? "" };
    if (op.kind === "INVESTIGATE") {
      const resolution = resolutions(op.record).find((x) => x === v.resolution);
      if (!resolution) throw Error();
      return {
        ...base,
        kind: op.kind,
        resolution,
        targetId:
          resolution === "RELOCATE" || resolution === "QUARANTINE"
            ? (v.target ?? null)
            : null,
        originalId: resolution === "REVERSE" ? (v.original ?? null) : null,
        evidence: v.evidence ?? "",
      };
    }
    if (op.kind === "APPROVE" || op.kind === "RETURN")
      return { ...base, kind: "DECIDE_CASE", approve: op.kind === "APPROVE" };
    return { ...base, kind: op.kind };
  }
  if ("request" in op)
    return {
      ...common,
      document: op.loan.document,
      kind: op.kind,
      requestId: op.request.id,
      loanId: op.loan.id,
      expectedVersion: op.loan.version,
      confirmed,
    };
  if ("loan" in op)
    return {
      ...common,
      document:
        op.kind === "REQUEST_EXTENSION" || op.kind === "REQUEST_RETURN"
          ? op.loan.document
          : common.document,
      kind: op.kind,
      loanId: op.loan.id,
      expectedVersion: op.loan.version,
      returnDue: v.due ?? "",
      confirmed,
    };
  const { tool, kind } = op;
  if (!tool.assetId) throw Error();
  const base = {
    ...common,
    assetId: tool.assetId,
    locationId: tool.locationId,
    expectedVersion: tool.technicalVersion,
    confirmed: true as const,
  };
  switch (kind) {
    case "REGISTER_ASSET":
      return {
        ...base,
        kind,
        expectedVersion: tool.version,
        materialId: tool.materialId,
        inventoryNumber: v.number ?? "",
        kit: v.kit ?? "",
      };
    case "SCHEDULE_INSPECTION":
      return {
        ...base,
        kind,
        inspectorId: v.inspector ?? "",
        due: v.due ?? "",
        qualification: v.qualification ?? "",
      };
    case "INSPECT_ASSET":
      return {
        ...base,
        kind,
        passed: v.result === "passed",
        nextDue: v.result === "passed" ? (v.due ?? null) : null,
      };
    case "REPORT_FAULT":
      return { ...base, kind };
    default:
      return { ...base, kind, targetId: v.target ?? "" };
  }
}

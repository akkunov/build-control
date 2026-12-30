import { useState } from "react";
import { role, matrix, actions } from "@build-control/contracts/access";
import {
  icon_settings,
  icon_building_2,
  icon_users,
  icon_warehouse,
  icon_clipboard_list,
} from "@build-control/ui/icons";
import type { Member } from "./access-model";
import { Row, Hint, type Context } from "./parts";
import s from "./panel.module.css";

type Role = Member["role"];
const icons = {
  DIR: icon_settings,
  ENG: icon_building_2,
  BRG: icon_users,
  WH: icon_warehouse,
};
const groups = [
  [
    "manageOrganization",
    "approveStructure",
    "planWork",
    "closeProject",
    "auditExport",
  ],
  [
    "assignCrews",
    "submitWork",
    "acceptWork",
    "manageDefects",
    "resubmitWork",
    "additionalVolume",
  ],
  [
    "createWarehouse",
    "materialCatalog",
    "individualNorms",
    "materialRequest",
    "approveDemand",
    "approveException",
    "warehouseIssue",
    "confirmReceipt",
    "allocateCrew",
  ],
  [
    "reportUsage",
    "confirmUsage",
    "reviewVariance",
    "transfer",
    "crossProject",
    "reassignReservation",
  ],
  [
    "reportLoss",
    "quarantine",
    "adjustDiscrepancy",
    "writeOffOwnLoss",
    "startInventory",
    "confirmInventory",
    "deletePosted",
  ],
  ["registerEquipment", "extendReturn", "checkFitness"],
] as const satisfies readonly (readonly (typeof actions)[number][])[];
export function Rights({
  ctx,
  choose,
  users,
}: {
  ctx: Context;
  choose: (v: Role | "all") => void;
  users: () => void;
}) {
  const { l } = ctx;
  return (
    <div className={s.split}>
      <section>
        <h2>{l.roles}</h2>
        <div className={s.box}>
          {role.options.map((r) => (
            <Row
              key={r}
              title={l[r]}
              detail={l[`scope${r}`]}
              icon={icons[r]}
              go={() => choose(r)}
            />
          ))}
        </div>
      </section>
      <section>
        <h2>{l.compare}</h2>
        <Row
          icon={icon_clipboard_list}
          title={l.compareAll}
          detail={l.compareHint}
          go={() => choose("all")}
        />
        <Row title={l.checkPerson} detail={l.checkHint} go={users} />
        <Hint title={l.accounts}>{l.admin}</Hint>
      </section>
    </div>
  );
}
export function Comparison({
  ctx,
  selected,
  choose,
  users,
}: {
  ctx: Context;
  selected: Role | "all";
  choose: (v: Role | "all") => void;
  users: () => void;
}) {
  const { l } = ctx;
  const [group, set] = useState("");
  const roles = selected === "all" ? role.options : [selected];
  const list = actions.filter(
    (a) =>
      a !== "finance" &&
      (!group || groups[Number(group)]?.some((x) => x === a)),
  );
  return (
    <>
      <div className={s.pair}>
        <select
          value={selected}
          aria-label={l.role}
          onChange={(e) =>
            choose(role.options.find((r) => r === e.target.value) ?? "all")
          }
        >
          <option value="all">{l.allRoles}</option>
          {role.options.map((r) => (
            <option key={r} value={r}>
              {l[r]}
            </option>
          ))}
        </select>
        <select
          value={group}
          aria-label={l.action}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">{l.compareAll}</option>
          {l.groups.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className={s.box}>
        <table role="table" aria-label={l.rights}>
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">{l.action}</th>
              {roles.map((r) => (
                <th role="columnheader" key={r}>
                  {l[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {list.map((a) => (
              <tr role="row" key={a}>
                <th role="rowheader" scope="row">
                  {l[a]}
                </th>
                {roles.map((r) => {
                  const key = matrix[a][role.options.indexOf(r)]!;
                  return (
                    <td role="cell" key={r}>
                      <span className={s.mini} aria-hidden="true">
                        {l[r]}
                      </span>
                      <span className={s.badge} data-tone={key}>
                        {l[key]}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={users}>{l.checkPerson}</button>
      <Hint title={l.accounts}>{l.admin}</Hint>
    </>
  );
}

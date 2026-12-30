import {
  icon_settings,
  icon_users,
  icon_circle_check,
  icon_triangle_alert,
  icon_history,
  icon_clipboard_list,
  icon_info,
} from "@build-control/ui/icons";
import { Row } from "../access/parts";
import type { helpKeys, Context } from "./model";
import s from "../access/panel.module.css";
import css from "./powers.module.css";
export function HelpRows({
  ctx,
  keys,
}: {
  ctx: Context;
  keys: readonly (
    | (typeof helpKeys)[number]
    | "changes"
    | "refresh"
    | "allActions"
    | "missingSite"
  )[];
}) {
  const { go, l, refresh } = ctx;
  const icons = {
    approvals: icon_circle_check,
    limits: icon_history,
    why: icon_settings,
    contacts: icon_users,
    who: icon_users,
    historyHelp: icon_info,
    myAccount: icon_settings,
    changes: icon_history,
    refresh: icon_history,
    allActions: icon_clipboard_list,
    missingSite: icon_triangle_alert,
  };
  return (
    <div className={s.box + " " + css.links}>
      {keys.map((k) => (
        <Row
          key={k}
          title={l[k]}
          icon={icons[k]}
          go={() => {
            if (k === "refresh") return refresh();
            if (k === "changes") return go({ screen: "history" });
            if (k === "allActions") return go({ screen: "actions" });
            go({ screen: "help", help: k === "missingSite" ? "why" : k });
          }}
        />
      ))}
    </div>
  );
}

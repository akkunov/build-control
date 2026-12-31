import { useState, type ComponentProps, type ReactNode } from "react";
import { Icon } from "@build-control/ui";
import { icon_chevron_right, icon_package } from "@build-control/ui/icons";
import { Panel } from "../../brigades/index/panels";
import { Badge } from "../../work/controls";
import type { Supply, Shipment } from "./use-supply";
import type { Labels } from "./labels";
import type { Operation } from "./commands";
import type { Language } from "../../work/labels";
import css from "./supply.module.css";
import s from "../../work/work.module.css";

export type Screen = {
  d: Supply;
  l: Labels;
  language: Language;
  tab: string;
  q: string;
  filter: string;
  archive: boolean;
  held: boolean;
  store: string;
  balance: string;
  day: string;
  sort: boolean;
  open: (op: Operation) => void;
  select: (k: string) => void;
  documentId?: string | undefined;
  viewDelivery: (shipment: Shipment) => void;
  expense: (id: string) => void;
};
export function Records({
  l,
  title,
  rows,
  action,
}: {
  l: Labels;
  title: string;
  rows: ReactNode[];
  action?: ReactNode;
}) {
  const [max, set] = useState(12);
  return (
    <Panel title={title + " · " + rows.length} action={action}>
      {rows.length ? (
        rows.slice(0, max)
      ) : (
        <p className={css.empty}>{l.noRows}</p>
      )}
      {rows.length > max && (
        <button className={css.more} onClick={() => set(max + 12)}>
          {l.more}
        </button>
      )}
    </Panel>
  );
}
export function Entry({
  title,
  sub,
  value,
  children,
  active = false,
  icon = icon_package,
  tone,
}: {
  title: string;
  sub?: string;
  value?: string;
  children?: ReactNode;
  active?: boolean;
  icon?: ComponentProps<typeof Icon>["icon"];
  tone?: ComponentProps<typeof Badge>["tone"];
}) {
  const row = (
    <>
      <span className={css.icon} data-icon-tone={tone}>
        <Icon icon={icon} size={20} decorative />
      </span>
      <span className={css.text}>
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {value && (
        <Badge tone={tone ?? (active ? "blue" : "plain")}>{value}</Badge>
      )}
      {children && <Icon icon={icon_chevron_right} decorative size={16} />}
    </>
  );
  return children ? (
    <details className={css.entry}>
      <summary>{row}</summary>
      <div className={css.body}>{children}</div>
    </details>
  ) : (
    <div className={css.entry}>
      <div className={css.row}>{row}</div>
    </div>
  );
}
export function Numbers({ items }: { items: [string, string][] }) {
  return (
    <dl className={css.numbers}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Commands({
  m,
  items,
}: {
  m: Pick<Screen, "l" | "open">;
  items: Operation[];
}) {
  return (
    <div className={s.actions}>
      {items.map((op) => (
        <button key={op.kind} data-command={op.kind} onClick={() => m.open(op)}>
          {m.l[op.kind]}
        </button>
      ))}
    </div>
  );
}

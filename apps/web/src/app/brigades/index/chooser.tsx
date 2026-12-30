import {
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import Link from "next/link";
import { Icon } from "@build-control/ui";
import { icon_chevron_right } from "@build-control/ui/icons";
import { join, type Copy } from "../../work/labels";
import { available, quantity, type Model } from "./model";
import type { Task } from "./use-work-index";
import s from "../../work/work.module.css";
import c from "./lists.module.css";

export function RowLink({
  href,
  title,
  description,
  value,
  icon,
}: {
  href: string;
  title: string;
  description?: string;
  value?: string;
  icon?: ComponentProps<typeof Icon>["icon"];
}) {
  const content = (
    <>
      {icon && <Icon decorative icon={icon} size={20} />}
      <span>
        {title}
        {description && <small>{description}</small>}
      </span>
      {value && <strong>{value}</strong>}
      <Icon icon={icon_chevron_right} size={16} decorative />
    </>
  );
  return href.startsWith("#") ? (
    <a className={c.rowLink} href={href}>
      {content}
    </a>
  ) : (
    <Link className={c.rowLink} href={href} prefetch={false}>
      {content}
    </Link>
  );
}

export function Chooser({
  l,
  title,
  label,
  children,
  primary = false,
  disabled = false,
}: {
  l: Copy;
  title: string;
  label: string;
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        disabled={disabled}
        className={primary ? s.primary : s.link}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        onClose={() => setOpen(false)}
        className={c.dialog}
        ref={dialog}
        aria-labelledby={id}
      >
        <div className={s.spread}>
          <h2 id={id}>{title}</h2>
          <button onClick={() => dialog.current?.close()}>{l.close}</button>
        </div>
        {open && children}
      </dialog>
    </>
  );
}

export function Assign({ m }: { m: Model }) {
  const { l, links, data } = m;
  const plans = data.plans.filter(available);
  return (
    <Chooser l={l} title={l.selectPlan} label={l.assignWork} primary>
      {plans.length ? (
        plans.map((p) => (
          <RowLink
            key={p.id}
            title={m.work(p)}
            href={links.assign(p)}
            description={join(m.sites.get(p.projectId), p.zone)}
            value={quantity(p.remaining, p.unit)}
          />
        ))
      ) : (
        <p>{l.noPlans}</p>
      )}
    </Chooser>
  );
}
export function PickTask({
  m,
  tasks,
  label,
  primary = false,
}: {
  m: Model;
  tasks: Task[];
  label: string;
  primary?: boolean;
}) {
  const { l, links } = m;
  return (
    <Chooser
      l={l}
      title={l.pickTask}
      label={label}
      primary={primary}
      disabled={!tasks.length}
    >
      {tasks.map((t) => (
        <RowLink
          key={t.id}
          title={m.work(t)}
          href={links.task(t)}
          description={join(t.project, t.zone, t.segment)}
        />
      ))}
    </Chooser>
  );
}

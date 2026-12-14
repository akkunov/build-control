import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { Icon, type IconDefinition } from "../icon";
import type { Density } from "../controls/field";
import { icon_loader_circle } from "../control-icons.generated";
import {
  icon_circle_alert,
  icon_circle_check,
  icon_circle_x,
  icon_clipboard_list,
  icon_clock,
  icon_refresh_cw,
  icon_search,
  icon_triangle_alert,
} from "../icons.generated";
import { normalizeProgress } from "./values";
import styles from "./data-display.module.css";

export type CardProps = ComponentPropsWithRef<"article">;
export function Card({ className, ...props }: CardProps) {
  return (
    <article
      {...props}
      className={[styles.card, className].filter(Boolean).join(" ")}
    />
  );
}

export function CardHeader({ children }: { children: ReactNode }) {
  return <header className={styles.header}>{children}</header>;
}
export type CardTitleProps = {
  children: ReactNode;
  as?: "h2" | "h3" | "h4" | "h5" | "h6";
  id?: string;
};
export function CardTitle({
  as: Heading = "h3",
  children,
  id,
}: CardTitleProps) {
  return (
    <Heading id={id} className="bc-type-auth-heading-card">
      {children}
    </Heading>
  );
}
export function CardDescription({ children }: { children: ReactNode }) {
  return (
    <p className={"bc-type-auth-body-emphasis " + styles.secondary}>
      {children}
    </p>
  );
}
export function CardContent({ children }: { children: ReactNode }) {
  return <div className={styles.content}>{children}</div>;
}
export function CardFooter({ children }: { children: ReactNode }) {
  return (
    <footer className={"bc-type-auth-caption " + styles.footer}>
      {children}
    </footer>
  );
}
export function CardActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

export type CardTone = "neutral" | "success" | "warning" | "error";
type NamedCard = {
  title: ReactNode;
  titleAs?: CardTitleProps["as"];
  description?: ReactNode;
  actions?: ReactNode;
};

function CardHeading({
  title,
  titleAs = "h3",
  description,
  actions,
  leading,
}: NamedCard & { leading?: ReactNode }) {
  return (
    <CardHeader>
      {leading}
      <div className={styles.heading}>
        <CardTitle as={titleAs}>{title}</CardTitle>
        {description != null && (
          <p className={"bc-type-auth-caption " + styles.secondary}>
            {description}
          </p>
        )}
      </div>
      {actions != null && <CardActions>{actions}</CardActions>}
    </CardHeader>
  );
}

export type KpiCardProps = NamedCard & {
  value: ReactNode;
  detail?: ReactNode;
  icon?: IconDefinition;
  detailIcon?: IconDefinition;
  trend?: "neutral" | "increase" | "decrease";
};
export function KpiCard({
  title,
  titleAs,
  value,
  detail,
  icon,
  detailIcon,
  trend = "neutral",
  description,
  actions,
}: KpiCardProps) {
  const Heading = titleAs ?? "h3";
  return (
    <Card data-family="kpi-card">
      <CardHeader>
        <div className={styles.heading}>
          <Heading className={"bc-type-auth-label-default " + styles.secondary}>
            {title}
          </Heading>
          {description != null && (
            <CardDescription>{description}</CardDescription>
          )}
        </div>
        {icon && <Icon icon={icon} decorative size={20} />}
        {actions != null && <CardActions>{actions}</CardActions>}
      </CardHeader>
      <p className="bc-type-auth-display-kpi">{value}</p>
      {detail != null && (
        <p
          className={"bc-type-auth-caption " + styles.detail}
          data-tone={
            trend === "increase"
              ? "success"
              : trend === "decrease"
                ? "error"
                : "neutral"
          }
        >
          {detailIcon && <Icon icon={detailIcon} decorative size={16} />}
          {detail}
        </p>
      )}
    </Card>
  );
}

export type ProjectCardProps = NamedCard & {
  icon?: IconDefinition;
  status?: ReactNode;
  progress?: ReactNode;
  owner?: ReactNode;
};
export function ProjectCard({
  icon,
  status,
  progress,
  owner,
  ...heading
}: ProjectCardProps) {
  return (
    <Card data-family="project-card">
      <CardHeading
        {...heading}
        leading={icon && <Icon icon={icon} decorative size={24} />}
      />
      {status}
      {progress}
      {owner != null && <CardFooter>{owner}</CardFooter>}
    </Card>
  );
}

export type BrigadeCardProps = NamedCard & {
  density?: Density;
  initials?: string;
  contact?: ReactNode;
  status?: ReactNode;
  tone?: "neutral" | "success";
};
export function BrigadeCard({
  density,
  initials,
  contact,
  status,
  tone = "neutral",
  ...heading
}: BrigadeCardProps) {
  return (
    <Card data-family="brigade-card" data-density={density}>
      <CardHeading
        {...heading}
        leading={
          initials && (
            <span
              className={"bc-type-auth-body-emphasis " + styles.avatar}
              aria-hidden="true"
            >
              {initials}
            </span>
          )
        }
      />
      <div className={styles.rule} />
      {contact != null && (
        <p className="bc-type-auth-body-default">{contact}</p>
      )}
      {status != null && (
        <p
          className={"bc-type-auth-label-default " + styles.tone}
          data-tone={tone}
        >
          {status}
        </p>
      )}
    </Card>
  );
}

export type MaterialCardProps = NamedCard & {
  icon?: IconDefinition;
  quantity: ReactNode;
  status?: ReactNode;
  tone?: CardTone;
  updated?: ReactNode;
};
export function MaterialCard({
  icon,
  quantity,
  status,
  tone = "neutral",
  updated,
  ...heading
}: MaterialCardProps) {
  return (
    <Card data-family="material-card">
      <CardHeading
        {...heading}
        leading={icon && <Icon icon={icon} decorative size={24} />}
      />
      <p className="bc-type-auth-number-balance">{quantity}</p>
      {status != null && (
        <p
          className={"bc-type-auth-label-default " + styles.tone}
          data-tone={tone}
        >
          {status}
        </p>
      )}
      {updated != null && <CardFooter>{updated}</CardFooter>}
    </Card>
  );
}

export type BadgeVariant = "neutral" | "info" | "review" | "success" | "danger";
const badgeIcons = {
  neutral: icon_clock,
  info: icon_refresh_cw,
  review: icon_clipboard_list,
  success: icon_circle_check,
  danger: icon_circle_x,
} satisfies Record<BadgeVariant, IconDefinition>;

export type BadgeProps = {
  children: ReactNode;
  variant?: BadgeVariant;
  icon?: IconDefinition | false;
};
export function Badge({ children, variant = "neutral", icon }: BadgeProps) {
  const glyph = icon ?? badgeIcons[variant];
  return (
    <span
      data-family="badge"
      data-variant={variant}
      className={"bc-type-auth-label-default " + styles.badge}
    >
      {glyph && <Icon icon={glyph} decorative size={16} />}
      <span>{children}</span>
    </span>
  );
}

export type ProgressProps = {
  label: string;
  value: number;
  valueText?: (value: number) => string;
  density?: Density;
};
export function Progress({ label, value, valueText, density }: ProgressProps) {
  const labelId = useId();
  const normalized = normalizeProgress(value);
  const display = valueText?.(normalized) ?? `${normalized}%`;
  return (
    <div
      data-family="progress"
      data-density={density}
      className={styles.progress}
    >
      <div className={"bc-type-auth-caption " + styles.progressLabel}>
        <span id={labelId}>{label}</span>
        <span aria-hidden="true" className="bc-type-auth-label-default">
          {display}
        </span>
      </div>
      <div
        className={styles.track}
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={normalized}
        aria-valuetext={valueText ? display : undefined}
      >
        <span
          className={styles.fill}
          data-empty={normalized === 0 || undefined}
          style={{ inlineSize: `${normalized}%` }}
        />
      </div>
    </div>
  );
}

export type MobileRecordProps = NamedCard & {
  value?: ReactNode;
  status?: ReactNode;
  statusTone?: CardTone;
  details?: readonly { id: string; label: ReactNode; value: ReactNode }[];
  selected?: boolean;
};
export function MobileRecord({
  value,
  status,
  statusTone,
  details,
  selected,
  ...heading
}: MobileRecordProps) {
  return (
    <Card data-family="mobile-record" data-selected={selected || undefined}>
      <CardHeading {...heading} />
      {details?.length || value != null || status != null ? (
        <>
          <div className={styles.rule} />
          {!!details?.length && (
            <dl className={styles.recordDetails}>
              {details.map(({ id, label, value }) => (
                <div key={id}>
                  <dt className={"bc-type-auth-caption " + styles.secondary}>
                    {label}
                  </dt>
                  <dd className="bc-type-auth-table-body">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {(value != null || status != null) && (
            <div className={styles.recordSummary}>
              {value != null && (
                <div
                  className={"bc-type-auth-body-emphasis " + styles.recordValue}
                  data-record-part="value"
                >
                  {value}
                </div>
              )}
              {status != null && (
                <div
                  className={[
                    "bc-type-auth-caption",
                    styles.recordStatus,
                    statusTone && styles.tone,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-record-part="status"
                  data-tone={statusTone}
                >
                  {status}
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </Card>
  );
}

export type EmptyStateProps = {
  title: string;
  titleAs?: CardTitleProps["as"];
  description?: string;
  action?: ReactNode;
  icon?: IconDefinition;
  variant?: "no-data" | "no-results" | "error";
  layout?: "standalone" | "embedded";
};
export function EmptyState({
  title,
  titleAs = "h3",
  description,
  action,
  icon,
  variant = "no-data",
  layout = "standalone",
}: EmptyStateProps) {
  const labelId = useId();
  const glyph =
    icon ??
    (variant === "no-results"
      ? icon_search
      : variant === "error"
        ? layout === "embedded"
          ? icon_circle_alert
          : icon_triangle_alert
        : icon_clipboard_list);
  return (
    <section
      data-family="empty-state"
      data-variant={variant}
      data-layout={layout}
      aria-labelledby={labelId}
      className={layout === "embedded" ? styles.emptyEmbedded : styles.state}
    >
      <Icon icon={glyph} decorative />
      <CardTitle as={titleAs} id={labelId}>
        {title}
      </CardTitle>
      {description && (
        <p className={"bc-type-auth-body-default " + styles.secondary}>
          {description}
        </p>
      )}
      {action && <CardActions>{action}</CardActions>}
    </section>
  );
}

export type LoadingStateProps = {
  title: string;
  description?: string;
  variant?: "inline" | "page" | "embedded";
};
export function LoadingState({
  title,
  description,
  variant = "inline",
}: LoadingStateProps) {
  return (
    <div
      role="status"
      data-family="loading-state"
      data-variant={variant}
      className={
        variant === "inline"
          ? styles.loadingInline
          : variant === "embedded"
            ? styles.loadingEmbedded
            : styles.state
      }
    >
      <Icon
        icon={icon_loader_circle}
        decorative
        size={variant === "inline" ? 20 : 24}
      />
      <div
        className={
          variant === "inline"
            ? "bc-type-auth-body-default"
            : "bc-type-auth-heading-card"
        }
      >
        {title}
      </div>
      {description &&
        (variant === "inline" ? (
          <CardDescription>{description}</CardDescription>
        ) : (
          <p
            className={
              (variant === "embedded"
                ? "bc-type-auth-body-default "
                : "bc-type-auth-caption ") + styles.secondary
            }
          >
            {description}
          </p>
        ))}
    </div>
  );
}

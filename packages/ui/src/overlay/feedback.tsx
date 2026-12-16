"use client";

import { Button, IconButton } from "../controls/button";
import type { Density } from "../controls/field";
import { icon_circle_alert } from "../control-icons.generated";
import { Icon } from "../icon";
import {
  icon_circle_check,
  icon_info,
  icon_triangle_alert,
  icon_wifi_off,
  icon_x,
} from "../icons.generated";
import styles from "./feedback.module.css";

export type FeedbackTone = "success" | "info" | "warning" | "error";
export type ToastTone = FeedbackTone | "offline";

const icons = {
  success: icon_circle_check,
  info: icon_info,
  warning: icon_triangle_alert,
  error: icon_circle_alert,
  offline: icon_wifi_off,
} as const;

type Message = {
  tone: ToastTone;
  title: string;
  description?: string;
  density?: Density;
};

type TextMessage = Omit<Message, "tone"> & { tone: FeedbackTone };

function FeedbackContent({ tone, title, description }: Message) {
  return (
    <div className={styles.content}>
      <Icon icon={icons[tone]} decorative size={20} />
      <div className={styles.copy}>
        <p className="bc-type-auth-body-emphasis">{title}</p>
        {description && <p className="bc-type-auth-caption">{description}</p>}
      </div>
    </div>
  );
}

/** Static message; dynamic announcements are owned by the caller. */
export function FeedbackMessage(props: TextMessage) {
  return (
    <div
      className={styles.message}
      data-feedback-family="message"
      data-tone={props.tone}
      data-density={props.density ?? "desktop"}
    >
      <FeedbackContent {...props} />
    </div>
  );
}

/** Associate an inline message with its field using aria-describedby. */
export function InlineFeedback({
  id,
  tone,
  text,
  density = "desktop",
}: {
  id?: string;
  tone: FeedbackTone;
  text: string;
  density?: Density;
}) {
  return (
    <p
      id={id}
      className={["bc-type-auth-caption", styles.inline].join(" ")}
      data-feedback-family="inline"
      data-tone={tone}
      data-density={density}
    >
      <Icon icon={icons[tone]} decorative size={16} />
      <span>{text}</span>
    </p>
  );
}

type Dismiss = {
  open: boolean;
  dismissLabel: string;
  onDismiss: () => void;
};

export type ToastProps = Message & Dismiss;

function FeedbackRow({
  dismissLabel,
  onDismiss,
  ...props
}: Message & Omit<Dismiss, "open">) {
  return (
    <div className={styles.surfaceRow}>
      <FeedbackContent {...props} />
      <IconButton
        icon={icon_x}
        variant="secondary"
        size={props.density === "mobile" ? "l" : "m"}
        label={dismissLabel}
        onClick={onDismiss}
      />
    </div>
  );
}

/** Controlled notification. No automatic dismissal, focus steal or modal lock. */
export function Toast({ open, dismissLabel, onDismiss, ...props }: ToastProps) {
  if (!open) return null;
  return (
    <div
      className={styles.surface}
      data-feedback-family="toast"
      data-tone={props.tone}
      data-density={props.density ?? "desktop"}
    >
      <FeedbackRow
        {...props}
        dismissLabel={dismissLabel}
        onDismiss={onDismiss}
      />
    </div>
  );
}

export type AlertProps = TextMessage &
  Dismiss & {
    action?: { label: string; onClick: () => void; disabled?: boolean };
  };

/** Persistent controlled in-flow feedback, not an alertdialog. */
export function Alert({
  action,
  open,
  dismissLabel,
  onDismiss,
  ...props
}: AlertProps) {
  if (!open) return null;
  return (
    <div
      className={styles.surface}
      data-feedback-family="alert"
      data-tone={props.tone}
      data-density={props.density ?? "desktop"}
    >
      <FeedbackRow
        {...props}
        dismissLabel={dismissLabel}
        onDismiss={onDismiss}
      />
      {action && (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            size={props.density === "mobile" ? "l" : "m"}
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        </div>
      )}
    </div>
  );
}

export type FeedbackAnnouncement = {
  /** Change for each new event, including consecutive identical messages. */
  eventId?: number | string;
  text: string;
  priority: "polite" | "assertive";
};

/**
 * Mount once before events. Visual surfaces are not live regions, so the
 * caller can announce a change once, with urgency independent of its color.
 */
export function FeedbackAnnouncer({
  announcement,
}: {
  announcement: FeedbackAnnouncement | null;
}) {
  return (
    <>
      <div className={styles.srOnly} role="status" aria-atomic="true">
        {announcement?.priority === "polite" && (
          <span key={announcement.eventId}>{announcement.text}</span>
        )}
      </div>
      <div className={styles.srOnly} role="alert" aria-atomic="true">
        {announcement?.priority === "assertive" && (
          <span key={announcement.eventId}>{announcement.text}</span>
        )}
      </div>
    </>
  );
}

"use client";

import { Button, IconButton } from "../controls/button";
import { bodyType, type Density } from "../controls/field";
import { Icon } from "../icon";
import {
  icon_circle_check,
  icon_circle_x,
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
  error: icon_circle_x,
  offline: icon_wifi_off,
} as const;

type Message = {
  tone: ToastTone;
  title: string;
  description?: string;
  density?: Density;
};

type TextMessage = Omit<Message, "tone"> & { tone: FeedbackTone };

function FeedbackContent({
  tone,
  title,
  description,
  density = "desktop",
}: Message) {
  return (
    <div className={styles.content}>
      <Icon icon={icons[tone]} decorative size={20} />
      <div className={styles.copy}>
        <p className="bc-type-auth-body-emphasis">{title}</p>
        {description && <p className={bodyType[density]}>{description}</p>}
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

export type ToastProps = Message & {
  open: boolean;
  dismissLabel: string;
  onDismiss: () => void;
};

/** Controlled notification. No automatic dismissal, focus steal or modal lock. */
export function Toast({
  open,
  dismissLabel,
  onDismiss,
  ...props
}: ToastProps) {
  if (!open) return null;
  return (
    <div
      className={styles.surface}
      data-feedback-family="toast"
      data-tone={props.tone}
      data-density={props.density ?? "desktop"}
    >
      <div className={styles.toastRow}>
        <FeedbackContent {...props} />
        <IconButton
          icon={icon_x}
          variant="ghost"
          size={props.density === "mobile" ? "m" : "s"}
          label={dismissLabel}
          onClick={onDismiss}
        />
      </div>
    </div>
  );
}

export type AlertProps = TextMessage & {
  action?: { label: string; onClick: () => void; disabled?: boolean };
};

/** In-flow persistent feedback, not an alertdialog or an automatic operation. */
export function Alert({ action, ...props }: AlertProps) {
  return (
    <div
      className={styles.surface}
      data-feedback-family="alert"
      data-tone={props.tone}
      data-density={props.density ?? "desktop"}
    >
      <FeedbackContent {...props} />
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
        {announcement?.priority === "polite" ? announcement.text : ""}
      </div>
      <div className={styles.srOnly} role="alert" aria-atomic="true">
        {announcement?.priority === "assertive" ? announcement.text : ""}
      </div>
    </>
  );
}

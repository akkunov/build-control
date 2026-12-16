import { useEffect, useId, useState } from "react";
import { getTranslator, type Key } from "@build-control/i18n/messages";
import { Badge, type Density } from "@build-control/ui";
import { Field } from "../../../packages/ui/src/controls/field";
import {
  AlertDialog,
  Confirmation,
} from "../../../packages/ui/src/overlay/decision-dialog";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";
import styles from "./overlay-decision-fixture.module.css";

const variants = [
  "approve",
  "reject",
  "info",
  "warning",
  "destructive",
  "error",
] as const;
type Variant = (typeof variants)[number];

const keys = {
  approve: ["approveTitle", "approveDescription", "approveAction"],
  reject: ["rejectTitle", "rejectDescription", "rejectAction"],
  info: ["infoTitle", "infoDescription", "acknowledge"],
  warning: ["warningTitle", "warningDescription", "acknowledge"],
  destructive: ["destructiveTitle", "destructiveDescription", "remove"],
  error: ["alertErrorTitle", "alertErrorDescription", "retry"],
} as const satisfies Record<Variant, readonly Key<"overlay">[]>;

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  const data = await getTranslator(language, "dataDisplay");
  const examples = await Promise.all(
    variants.map(async (variant) => {
      const [title, description, action] = keys[variant];
      return {
        variant,
        title: await t(title),
        description: await t(description),
        action: await t(action),
      };
    }),
  );
  return {
    examples,
    cancel: await t("cancel"),
    close: await t("close"),
    pending: await t("loading"),
    reason: await t("reason"),
    details: await t("detailsExample"),
    workDetails: await t("decisionWorkDetails"),
    workVolume: await t("decisionWorkVolume"),
    reasonPlaceholder: await t("reasonPlaceholder"),
    notStarted: await data("notStarted"),
    error: await t("alertErrorDescription"),
  };
}

const translations = {
  ru: await labels("ru"),
  ky: await labels("ky"),
};

export default function DecisionFixture({
  language,
  density,
}: {
  language: "ru" | "ky";
  density: Density;
}) {
  const text = translations[language];
  const [variant, setVariant] = useState<Variant>("approve");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"ready" | "pending" | "error">("ready");
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const [actions, setActions] = useState(0);
  const [ready, setReady] = useState(false);
  const example = text.examples.find((item) => item.variant === variant);

  useEffect(() => {
    const fail = () => setStatus("error");
    const complete = () => setOpen(false);
    document.addEventListener("fixture-fail", fail);
    document.addEventListener("fixture-complete", complete);
    setReady(true);
    return () => {
      document.removeEventListener("fixture-fail", fail);
      document.removeEventListener("fixture-complete", complete);
    };
  }, []);

  if (!example) throw new Error("Unknown decision fixture variant");
  const stateProps =
    status === "error" ? { status, errorMessage: text.error } : { status };
  const common = {
    ...stateProps,
    open,
    density,
    title: example.title,
    description: example.description,
    actionLabel: status === "pending" ? text.pending : example.action,
    onOpenChange: (next: false) => setOpen(next),
    onAction: () => {
      setActions((count) => count + 1);
      setStatus("pending");
    },
  };

  return (
    <main
      style={{
        minHeight: "180vh",
        padding: 16,
        background: "var(--bc-surface-canvas)",
        color: "var(--bc-text-primary)",
      }}
    >
      <h1>{text.details}</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {text.examples.map((item) => (
          <button
            key={item.variant}
            type="button"
            data-testid={"open-" + item.variant}
            onClick={() => {
              setVariant(item.variant);
              setStatus("ready");
              setReason("");
              setOpen(true);
            }}
          >
            {item.title}
          </button>
        ))}
      </div>
      <span hidden data-testid="fixture-ready">
        {String(ready)}
      </span>
      <span hidden data-testid="actions">
        {actions}
      </span>
      {variant === "approve" || variant === "reject" ? (
        <Confirmation
          {...common}
          variant={variant}
          cancelLabel={text.cancel}
          closeLabel={text.close}
        >
          <div className={styles.summary}>
            <p className="bc-type-auth-caption">{text.workDetails}</p>
            <p className="bc-type-auth-number-balance">{text.workVolume}</p>
            <div>
              <Badge variant="neutral">{text.notStarted}</Badge>
            </div>
          </div>
          {variant === "reject" && (
            <Field
              id={reasonId}
              density={density}
              label={text.reason}
              required
              helperText={reason.length + " / 500"}
            >
              <textarea
                id={reasonId}
                className={[
                  density === "mobile"
                    ? "bc-type-auth-body-mobile"
                    : "bc-type-auth-body-default",
                  styles.comment,
                ].join(" ")}
                aria-describedby={reasonId + "-help"}
                placeholder={text.reasonPlaceholder}
                required
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          )}
        </Confirmation>
      ) : variant === "destructive" ? (
        <AlertDialog {...common} variant={variant} cancelLabel={text.cancel} />
      ) : (
        <AlertDialog {...common} variant={variant} />
      )}
    </main>
  );
}

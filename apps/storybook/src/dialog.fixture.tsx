import { useEffect, useRef, useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import { Badge, Input, Select, type Density } from "@build-control/ui";
import {
  Dialog,
  type DialogProps,
} from "../../../packages/ui/src/overlay/dialog";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  const data = await getTranslator(language, "dataDisplay");
  return {
    title: await t("title"),
    newTitle: await t("dialogNew"),
    description: await t("dialogDescription"),
    close: await t("close"),
    cancel: await t("cancel"),
    save: await t("save"),
    loading: await t("loading"),
    name: await t("objectName"),
    example: await t("objectExample"),
    type: await t("workType"),
    work: await t("workExample"),
    details: await t("detailsExample"),
    responsible: await t("responsibleExample"),
    fieldError: await t("fieldError"),
    error: await t("saveError"),
    errorDescription: await t("saveErrorDescription"),
    notStarted: await data("notStarted"),
  };
}

const translations = {
  ru: await labels("ru"),
  ky: await labels("ky"),
};
const states = ["form", "details", "loading", "error"] as const;

export default function DialogFixture({
  language,
  density,
}: {
  language: "ru" | "ky";
  density: Density;
}) {
  const text = translations[language];
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<DialogProps["state"]>("form");
  const [name, setName] = useState(text.example);
  const [actions, setActions] = useState(0);
  const [requests, setRequests] = useState<readonly string[]>([]);
  const [ready, setReady] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Test-only simulated result; never calls an API or persists data.
    const fail = () => setState("error");
    const complete = () => setOpen(false);
    document.addEventListener("fixture-fail", fail);
    document.addEventListener("fixture-complete", complete);
    setReady(true);
    return () => {
      document.removeEventListener("fixture-fail", fail);
      document.removeEventListener("fixture-complete", complete);
    };
  }, []);

  const stateProps =
    state === "error"
      ? {
          state,
          error: { title: text.error, description: text.errorDescription },
        }
      : { state };

  return (
    <main
      style={{
        minHeight: "180vh",
        padding: 16,
        background: "var(--bc-surface-canvas)",
        color: "var(--bc-text-primary)",
      }}
    >
      <h1>{text.title}</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {states.map((variant) => (
          <button
            type="button"
            key={variant}
            data-testid={"open-" + variant}
            onClick={() => {
              setState(variant);
              setName(text.example);
              setOpen(true);
            }}
          >
            {variant === "details"
              ? text.title
              : variant === "loading"
                ? text.loading
                : variant === "error"
                  ? text.error
                  : text.newTitle}
          </button>
        ))}
      </div>
      <span hidden data-testid="fixture-ready">
        {String(ready)}
      </span>
      <span hidden data-testid="actions">
        {actions}
      </span>
      <span hidden data-testid="requests">
        {JSON.stringify(requests)}
      </span>
      <Dialog
        {...stateProps}
        open={open}
        density={density}
        title={state === "details" ? text.title : text.newTitle}
        description={text.description}
        closeLabel={text.close}
        cancelLabel={text.cancel}
        actionLabel={state === "loading" ? text.loading : text.save}
        initialFocus={() => input.current}
        onOpenChange={(next, reason) => {
          setRequests((items) => [...items, reason]);
          setOpen(next);
        }}
        onAction={() => {
          setActions((count) => count + 1);
          if (state === "details") setOpen(false);
          else setState("loading");
        }}
      >
        {state === "details" ? (
          <>
            <div>
              <Badge variant="neutral">{text.notStarted}</Badge>
            </div>
            <p className="bc-type-auth-body-emphasis" style={{ margin: 0 }}>
              {text.details}
            </p>
            <p
              className={
                density === "mobile"
                  ? "bc-type-auth-body-mobile"
                  : "bc-type-auth-body-default"
              }
              style={{ margin: 0, color: "var(--bc-text-secondary)" }}
            >
              {text.responsible}
            </p>
          </>
        ) : (
          <>
            <Input
              ref={input}
              density={density}
              label={text.name}
              value={name}
              onChange={(event) => setName(event.target.value)}
              {...(state === "error" ? { error: text.fieldError } : {})}
            />
            <Select
              density={density}
              label={text.type}
              options={[{ value: "reinforcement", label: text.work }]}
              defaultValue="reinforcement"
            />
          </>
        )}
      </Dialog>
    </main>
  );
}

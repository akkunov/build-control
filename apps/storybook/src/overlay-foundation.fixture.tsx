import { useEffect, useRef, useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import { OverlaySurface } from "../../../packages/ui/src/overlay/overlay-foundation";
import "@build-control/design-tokens/tokens.css";
import "@build-control/ui/foundation.css";

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "dataDisplay");
  return {
    title: await t("title"),
    table: await t("table"),
    filters: await t("filters"),
    select: await t("select"),
    apply: await t("apply"),
    reset: await t("reset"),
    ready: await t("ready"),
    longName: await t("longName"),
    previous: await t("previous"),
    next: await t("next"),
  };
}

const translations = {
  ru: await labels("ru"),
  ky: await labels("ky"),
};

// Test-only fixture: the foundation is not yet a public package export.
export default function OverlayFoundationFixture({
  language,
  initialOpen = false,
  placement = "center",
}: {
  language: "ru" | "ky";
  initialOpen?: boolean;
  placement?: "center" | "end" | "bottom";
}) {
  const text = translations[language];
  const [open, setOpen] = useState(initialOpen);
  const [nested, setNested] = useState(initialOpen);
  const [mounted, setMounted] = useState(true);
  const [allowEscape, setAllowEscape] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [requests, setRequests] = useState<readonly string[]>([]);
  const [effects, setEffects] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const nestedTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setEffects((count) => count + 1);
  }, []);

  return (
    <main
      style={{
        minHeight: "180vh",
        color: "var(--bc-text-primary)",
        background: "var(--bc-surface-canvas)",
      }}
    >
      <h1>{text.title}</h1>
      <button
        type="button"
        data-testid="trigger"
        ref={trigger}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        {text.table}
      </button>
      <span hidden data-testid="effects">
        {effects}
      </span>
      <span hidden data-testid="requests">
        {JSON.stringify(requests)}
      </span>
      {mounted && (
        <OverlaySurface
          open={open}
          placement={placement}
          label={text.table}
          scrim={transparent ? "transparent" : "dimmed"}
          initialFocus={() => nestedTrigger.current}
          fallbackFocus={() => trigger.current}
          dismissOnOutside
          onOpenChange={(next, reason) => {
            setRequests((items) => [...items, "outer:" + reason]);
            if (reason !== "escape" || allowEscape) setOpen(next);
          }}
          hostContent={
            <>
              <button
                ref={nestedTrigger}
                type="button"
                data-testid="host"
                style={{
                  position: "absolute",
                  insetBlockEnd: 8,
                  insetInlineEnd: 8,
                  maxInlineSize: "100%",
                }}
                onClick={() => setNested(true)}
              >
                {text.filters}
              </button>
              <OverlaySurface
                open={nested}
                label={text.filters}
                fallbackFocus={() => nestedTrigger.current}
                onOpenChange={(next, reason) => {
                  setRequests((items) => [...items, "inner:" + reason]);
                  setNested(next);
                }}
              >
                <div style={{ padding: 16, display: "grid", gap: 8 }}>
                  <h2>{text.filters}</h2>
                  <button
                    type="button"
                    data-testid="close-parent"
                    onClick={() => setOpen(false)}
                  >
                    {text.previous}
                  </button>
                  <form method="dialog">
                    <button type="submit" data-testid="close-inner">
                      {text.apply}
                    </button>
                  </form>
                </div>
              </OverlaySurface>
            </>
          }
        >
          <div
            style={{
              width: 480,
              maxWidth: "100%",
              boxSizing: "border-box",
              padding: "16px 16px 64px",
              display: "grid",
              gap: 8,
            }}
          >
            <h2>{text.table}</h2>
            <p>{text.longName}</p>
            <button
              type="button"
              data-testid="allow"
              onClick={() => setAllowEscape(true)}
            >
              {text.ready}
            </button>
            <button
              type="button"
              data-testid="scrim"
              onClick={() => setTransparent((value) => !value)}
            >
              {text.reset}
            </button>
            <button
              type="button"
              data-testid="unmount"
              onClick={() => {
                setMounted(false);
                setOpen(false);
                setNested(false);
              }}
            >
              {text.next}
            </button>
            <form method="dialog">
              <button type="submit" data-testid="close">
                {text.apply}
              </button>
            </form>
          </div>
        </OverlaySurface>
      )}
    </main>
  );
}

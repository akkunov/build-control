import { useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import type { Density } from "@build-control/ui";
import {
  OverlayFooter,
  OverlayHeader,
} from "../../../packages/ui/src/overlay/overlay-chrome";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  return {
    title: await t("title"),
    description: await t("description"),
    close: await t("close"),
    cancel: await t("cancel"),
    save: await t("save"),
    loading: await t("loading"),
    remove: await t("remove"),
    acknowledge: await t("acknowledge"),
  };
}

const translations = {
  ru: await labels("ru"),
  ky: await labels("ky"),
};

const densities: readonly Density[] = ["desktop", "mobile"];
const footerStates = ["default", "loading", "destructive", "single"] as const;

export default function OverlayChromeFixture({
  language,
}: {
  language: "ru" | "ky";
}) {
  const text = translations[language];
  const [events, setEvents] = useState<readonly string[]>([]);
  const record = (event: string) =>
    setEvents((previous) => [...previous, event]);
  return (
    <main
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: 24,
        padding: 16,
        color: "var(--bc-text-primary)",
        background: "var(--bc-surface-canvas)",
      }}
    >
      <h1 style={{ margin: 0, lineHeight: "32px" }}>{text.title}</h1>
      <span hidden data-testid="chrome-events">
        {JSON.stringify(events)}
      </span>
      {densities.map((density) => (
        <div
          key={density}
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: 24,
            width: density === "desktop" ? 448 : 326,
            maxWidth: "100%",
            minWidth: 0,
          }}
        >
          {[true, false].map((close) => {
            const state = close ? "default" : "no-close";
            return (
              <div key={state} data-testid={density + "-header-" + state}>
                <OverlayHeader
                  density={density}
                  title={text.title}
                  description={text.description}
                  {...(close
                    ? {
                        close: {
                          label: text.close,
                          onClose: () => record(density + ":close"),
                        },
                      }
                    : {})}
                />
              </div>
            );
          })}
          {footerStates.map((state) => {
            const loading = state === "loading";
            const destructive = state === "destructive";
            const single = state === "single";
            const label = loading
              ? text.loading
              : destructive
                ? text.remove
                : single
                  ? text.acknowledge
                  : text.save;
            return (
              <div key={state} data-testid={density + "-footer-" + state}>
                <OverlayFooter
                  density={density}
                  loading={loading}
                  destructive={destructive}
                  primary={{
                    label,
                    onClick: () => record(density + ":" + state + ":primary"),
                  }}
                  {...(!single
                    ? {
                        secondary: {
                          label: text.cancel,
                          onClick: () =>
                            record(density + ":" + state + ":secondary"),
                        },
                      }
                    : {})}
                />
              </div>
            );
          })}
        </div>
      ))}
    </main>
  );
}

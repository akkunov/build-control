import { useEffect, useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import {
  Button,
  EmptyState,
  LoadingState,
  type Density,
} from "@build-control/ui";
import { icon_lock } from "../../../packages/ui/src/control-icons.generated";
import {
  icon_circle_alert,
  icon_search,
  icon_wifi_off,
} from "../../../packages/ui/src/icons.generated";
import {
  Skeleton,
  type SkeletonVariant,
} from "../../../packages/ui/src/overlay/skeleton";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";

const skeletons = ["card", "list", "table", "form"] as const;
const errors = ["network", "server", "missing", "forbidden"] as const;

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  const d = await getTranslator(language, "dataDisplay");
  return {
    heading: await d("feedback"),
    inline: await t("systemLoadingInline"),
    page: await t("systemLoadingTitle"),
    detail: await t("systemLoadingDetail"),
    empty: await t("systemEmptyTitle"),
    emptyDetail: await t("systemEmptyDetail"),
    create: await t("systemCreate"),
    noResults: await t("systemNoResults"),
    noResultsDetail: await t("systemNoResultsDetail"),
    reset: await t("systemReset"),
    retry: await t("systemRetry"),
    back: await t("systemBack"),
    errors: {
      network: {
        title: await t("systemNetworkTitle"),
        description: await t("systemNetworkDetail"),
      },
      server: {
        title: await t("systemServerTitle"),
        description: await t("systemServerDetail"),
      },
      missing: {
        title: await t("systemMissingTitle"),
        description: await t("systemMissingDetail"),
      },
      forbidden: {
        title: await t("systemForbiddenTitle"),
        description: await t("systemForbiddenDetail"),
      },
    },
  };
}

const translations = { ru: await labels("ru"), ky: await labels("ky") };
const icons = {
  network: icon_wifi_off,
  server: icon_circle_alert,
  missing: icon_search,
  forbidden: icon_lock,
};

export default function SystemStatesFixture({
  language,
  density,
}: {
  language: "ru" | "ky";
  density: Density;
}) {
  const text = translations[language];
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState<readonly string[]>([]);
  useEffect(() => setReady(true), []);
  const size = density === "mobile" ? "l" : "m";
  const panel = {
    inlineSize: density === "mobile" ? "min(100%, 358px)" : "min(100%, 480px)",
    minInlineSize: 0,
  };

  function record(event: string) {
    setEvents((previous) => [...previous, event]);
  }

  return (
    <main
      style={{
        padding: 16,
        display: "grid",
        gap: 16,
        justifyItems: "start",
        background: "var(--bc-surface-canvas)",
        color: "var(--bc-text-primary)",
      }}
    >
      <h1>{text.heading}</h1>
      <span hidden data-testid="fixture-ready">
        {String(ready)}
      </span>
      <span hidden data-testid="events">
        {JSON.stringify(events)}
      </span>
      {skeletons.map((variant: SkeletonVariant) => (
        <div
          key={variant}
          data-system-state={"skeleton-" + variant}
          style={panel}
        >
          <Skeleton variant={variant} label={text.page} density={density} />
        </div>
      ))}
      {errors.map((kind) => (
        <div key={kind} data-system-state={"error-" + kind} style={panel}>
          <EmptyState
            {...text.errors[kind]}
            titleAs="h2"
            variant="error"
            icon={icons[kind]}
            action={
              <Button size={size} onClick={() => record("error-" + kind)}>
                {kind === "network" || kind === "server"
                  ? text.retry
                  : text.back}
              </Button>
            }
          />
        </div>
      ))}
      <div
        data-system-state="loading-inline"
        style={{ inlineSize: "max-content", maxInlineSize: "100%" }}
      >
        <LoadingState title={text.inline} />
      </div>
      <div data-system-state="loading-page" style={panel}>
        <LoadingState
          title={text.page}
          description={text.detail}
          variant="page"
        />
      </div>
      <div data-system-state="empty-no-data" style={panel}>
        <EmptyState
          titleAs="h2"
          title={text.empty}
          description={text.emptyDetail}
          action={
            <Button size={size} onClick={() => record("empty-no-data")}>
              {text.create}
            </Button>
          }
        />
      </div>
      <div data-system-state="empty-no-results" style={panel}>
        <EmptyState
          titleAs="h2"
          title={text.noResults}
          description={text.noResultsDetail}
          variant="no-results"
          action={
            <Button
              size={size}
              variant="secondary"
              onClick={() => record("empty-no-results")}
            >
              {text.reset}
            </Button>
          }
        />
      </div>
    </main>
  );
}

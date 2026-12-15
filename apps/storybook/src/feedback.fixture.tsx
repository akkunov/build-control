import { useEffect, useState } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import { Button, type Density } from "@build-control/ui";
import {
  Alert,
  FeedbackAnnouncer,
  FeedbackMessage,
  InlineFeedback,
  Toast,
  type FeedbackAnnouncement,
  type FeedbackTone,
  type ToastTone,
} from "../../../packages/ui/src/overlay/feedback";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";

const tones = ["success", "info", "warning", "error"] as const;
const toastTones = [...tones, "offline"] as const;

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  const messages = {
    success: {
      title: await t("feedbackSuccessTitle"),
      description: await t("feedbackSuccessDescription"),
    },
    info: {
      title: await t("feedbackInfoTitle"),
      description: await t("feedbackInfoDescription"),
    },
    warning: {
      title: await t("feedbackWarningTitle"),
      description: await t("feedbackWarningDescription"),
    },
    error: {
      title: await t("feedbackErrorTitle"),
      description: await t("feedbackErrorDescription"),
    },
    offline: {
      title: await t("feedbackOfflineTitle"),
      description: await t("feedbackOfflineDescription"),
    },
  } satisfies Record<ToastTone, { title: string; description: string }>;
  return {
    messages,
    close: await t("close"),
    retry: await t("retry"),
    show: await t("feedbackShow"),
  };
}

const translations = { ru: await labels("ru"), ky: await labels("ky") };

export default function FeedbackFixture({
  language,
  density,
}: {
  language: "ru" | "ky";
  density: Density;
}) {
  const text = translations[language];
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState<readonly ToastTone[]>([]);
  const [actions, setActions] = useState(0);
  const [announcement, setAnnouncement] =
    useState<FeedbackAnnouncement | null>(null);

  useEffect(() => setReady(true), []);

  function announce(tone: FeedbackTone) {
    setAnnouncement({
      text: text.messages[tone].title + ". " + text.messages[tone].description,
      priority: tone === "error" ? "assertive" : "polite",
    });
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: 16,
        display: "grid",
        gap: 16,
        background: "var(--bc-surface-canvas)",
        color: "var(--bc-text-primary)",
      }}
    >
      <h1>{text.show}</h1>
      <FeedbackAnnouncer announcement={announcement} />
      <span hidden data-testid="fixture-ready">
        {String(ready)}
      </span>
      <span hidden data-testid="actions">
        {actions}
      </span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {tones.map((tone) => (
          <Button
            key={tone}
            data-testid={"announce-" + tone}
            onClick={() => announce(tone)}
          >
            {text.messages[tone].title}
          </Button>
        ))}
      </div>
      {tones.map((tone) => (
        <FeedbackMessage
          key={tone}
          tone={tone}
          density={density}
          {...text.messages[tone]}
        />
      ))}
      {toastTones.map((tone) => (
        <Toast
          key={tone}
          tone={tone}
          density={density}
          {...text.messages[tone]}
          open={!dismissed.includes(tone)}
          dismissLabel={text.close}
          onDismiss={() => {
            setDismissed((items) => [...items, tone]);
          }}
        />
      ))}
      {tones.map((tone) => (
        <Alert
          key={tone}
          tone={tone}
          density={density}
          {...text.messages[tone]}
          {...(tone === "error" || tone === "warning"
            ? {
                action: {
                  label: text.retry,
                  onClick: () => setActions((n) => n + 1),
                },
              }
            : {})}
        />
      ))}
      {tones.map((tone) => (
        <InlineFeedback
          key={tone}
          tone={tone}
          density={density}
          text={text.messages[tone].title}
        />
      ))}
    </main>
  );
}

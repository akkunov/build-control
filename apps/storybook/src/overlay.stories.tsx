import { useSyncExternalStore } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { isLanguage } from "@build-control/i18n/locale";
import type { Density } from "@build-control/ui";
import DialogFixture from "./dialog.fixture";
import AdvancedOverlayFixture from "./advanced-overlay.fixture";
import DecisionFixture from "./overlay-decision.fixture";
import FeedbackFixture from "./feedback.fixture";
import SystemStatesFixture from "./system-states.fixture";

const meta = { title: "Build Control/Overlay" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const mobileQuery = "(max-width: 47.999rem)";
function subscribe(change: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
function useDensity(): Density {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  return mobile ? "mobile" : "desktop";
}

function story(Fixture: typeof DialogFixture): Story {
  return {
    render: (_, context) => {
      const value: unknown = context.globals.language;
      const language = isLanguage(value) ? value : "ru";
      return <Example key={language} Fixture={Fixture} language={language} />;
    },
  };
}

function Example({
  Fixture,
  language,
}: {
  Fixture: typeof DialogFixture;
  language: "ru" | "ky";
}) {
  const density = useDensity();
  return (
    <div data-density={density} data-language={language}>
      <Fixture language={language} density={density} />
    </div>
  );
}

export const Dialog = story(DialogFixture);
export const Decisions = story(DecisionFixture);
export const PanelsAndPopover = story(AdvancedOverlayFixture);
export const Feedback = story(FeedbackFixture);
export const SystemStates = story(SystemStatesFixture);

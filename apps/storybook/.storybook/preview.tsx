import { useLayoutEffect, type ReactNode } from "react";
import type { Preview } from "@storybook/react-vite";
import {
  isLanguage,
  localeByLanguage,
  type Language,
} from "@build-control/i18n/locale";
import { getTranslator } from "@build-control/i18n/messages";
import {
  parseThemePreference,
  themePreferences,
  type ThemePreference,
} from "@build-control/ui/theme";
import { useDocumentTheme } from "@build-control/ui/theme-client";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";

const translate = await getTranslator("ru", "design");
const common = await getTranslator("ru", "common");

function Environment({
  language,
  theme,
  children,
}: {
  language: Language;
  theme: ThemePreference;
  children: ReactNode;
}) {
  useDocumentTheme(theme);
  useLayoutEffect(() => {
    document.documentElement.lang = localeByLanguage[language];
  }, [language]);
  return children;
}

export default {
  parameters: {
    layout: "fullscreen",
    backgrounds: { disable: true },
    viewport: {
      options: Object.fromEntries(
        [320, 390, 768, 1024, 1440].map((width) => [
          "bc" + width,
          {
            name: width + " px",
            styles: {
              width: width + "px",
              height: width === 1440 ? "960px" : "900px",
            },
          },
        ]),
      ),
    },
  },
  initialGlobals: { language: "ru", theme: "system" },
  globalTypes: {
    language: {
      name: await common("language"),
      toolbar: {
        items: [
          { value: "ru", title: "RU" },
          { value: "ky", title: "KY" },
        ],
        dynamicTitle: true,
      },
    },
    theme: {
      name: await translate("theme"),
      toolbar: {
        items: await Promise.all(
          themePreferences.map(async (value) => ({
            value,
            title: await translate(value),
          })),
        ),
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, { globals }) => (
      <Environment
        language={isLanguage(globals.language) ? globals.language : "ru"}
        theme={parseThemePreference(globals.theme)}
      >
        <Story />
      </Environment>
    ),
  ],
} satisfies Preview;

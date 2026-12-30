import { cookies } from "next/headers";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { ThemeControl } from "../theme-control";
import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { PowersPanel } from "./panel";

export default async function PowersPage() {
  const language = await requestLanguage();
  const a11y = await getTranslator(language, "accessibility");
  const design = await getTranslator(language, "design");
  const initial = parseThemePreference(
    (await cookies()).get(themePreferenceCookie)?.value,
  );
  return (
    <PowersPanel
      theme={
        <ThemeControl
          compact
          initial={initial}
          label={await design("theme")}
          options={{
            system: await design("system"),
            light: await design("light"),
            dark: await design("dark"),
          }}
        />
      }
      language={language}
      labels={await accessLabels(language)}
      shellLabels={{
        brand: await a11y("shellBrand"),
        navigation: await a11y("shellNavigation"),
        more: await a11y("shellMore"),
        collapse: await a11y("shellCollapse"),
        expand: await a11y("shellExpand"),
        skip: await a11y("shellSkip"),
      }}
    />
  );
}

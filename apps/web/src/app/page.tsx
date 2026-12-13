import { getTranslator } from "@build-control/i18n/messages";
import { localeFormatters } from "@build-control/i18n/formatters";
import { LanguageControl } from "./language-control";
import { cookies } from "next/headers";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { ThemeControl } from "./theme-control";
import { requestLanguage } from "./locale-request";

export default async function FoundationPage() {
  const language = await requestLanguage();
  const translate = await getTranslator(language, "common");
  const design = await getTranslator(language, "design");
  const [themeLabel, system, light, dark] = await Promise.all([
    design("theme"),
    design("system"),
    design("light"),
    design("dark"),
  ]);
  const preference = parseThemePreference(
    (await cookies()).get(themePreferenceCookie)?.value,
  );
  const format = localeFormatters(language);
  const [title, description, label, error, sample] = await Promise.all([
    translate("title"),
    translate("description"),
    translate("language"),
    translate("languageError"),
    translate("formatExample", {
      amount: format.currency("9007199254740993.17"),
      dateTime: format.dateTime(new Date("2026-12-10T20:30:00Z")),
    }),
  ]);
  return (
    <main className="bc-type-auth-body-default">
      <h1 className="bc-type-auth-heading-page">{title}</h1>
      <p>{description}</p>
      <p>{sample}</p>
      <LanguageControl language={language} label={label} error={error} />
      <ThemeControl
        initial={preference}
        label={themeLabel}
        options={{ system, light, dark }}
      />
    </main>
  );
}

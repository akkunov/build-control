import { getTranslator } from "@build-control/i18n/messages";
import { localeFormatters } from "@build-control/i18n/formatters";
import { LanguageControl } from "./language-control";
import { requestLanguage } from "./locale-request";

export default async function FoundationPage() {
  const language = await requestLanguage();
  const translate = await getTranslator(language, "common");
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
    <main>
      <h1>{title}</h1>
      <p>{description}</p>
      <p>{sample}</p>
      <LanguageControl language={language} label={label} error={error} />
    </main>
  );
}

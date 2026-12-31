import { businessTimeZone, localeByLanguage } from "@build-control/i18n/locale";
import { formatInputDate } from "@build-control/i18n/formatters";
export function stamp(
  value: string,
  language: "ru" | "ky",
  part: "date" | "time" | "both" = "both",
) {
  const instant = new Date(value);
  // Chromium may lack ky-KG calendar data. Convert to the Bishkek day
  // before using the same localized calendar fallback as the work overview.
  const timeZone = businessTimeZone;
  const time = new Intl.DateTimeFormat(
    [localeByLanguage[language], localeByLanguage.ru],
    {
      timeZone,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(instant);
  if (part === "time") return time;
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(instant);
  const date = formatInputDate(language, new Date(day + "T00:00:00Z"));
  return part === "date" ? date : date + " · " + time;
}

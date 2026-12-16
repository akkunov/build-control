import {
  businessTimeZone,
  currency,
  localeByLanguage,
  type Language,
} from "./locale.ts";

export function localeFormatters(language: Language) {
  const locale = localeByLanguage[language];
  const constructors: readonly {
    readonly name: string;
    supportedLocalesOf(locale: string): string[];
  }[] = [
    Intl.NumberFormat,
    Intl.DateTimeFormat,
    Intl.RelativeTimeFormat,
    Intl.PluralRules,
  ];
  for (const constructor of constructors) {
    if (!constructor.supportedLocalesOf(locale).length) {
      throw new RangeError(
        `Runtime Intl lacks ${constructor.name} data for ${locale}`,
      );
    }
  }
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 20,
  });
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 20,
  });
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: businessTimeZone,
  });
  const time = new Intl.DateTimeFormat(locale, {
    timeStyle: "short",
    timeZone: businessTimeZone,
  });
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: businessTimeZone,
  });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const plural = new Intl.PluralRules(locale);
  return {
    integer(value: number | bigint): string {
      if (typeof value === "number" && !Number.isSafeInteger(value)) {
        throw new RangeError("Expected a safe integer or bigint");
      }
      return integer.format(value);
    },
    decimal: decimal.format,
    percent: percent.format,
    currency(value: `${number}` | bigint): string {
      // Exact major units. Reject a scale that would require display rounding.
      if (
        typeof value !== "bigint" &&
        (typeof value !== "string" || !/^-?\d+(?:\.\d{1,20})?$/.test(value))
      ) {
        throw new RangeError("Expected an exact KGS decimal string or bigint");
      }
      const parts = money.formatToParts(value);
      if (parts.some(({ type }) => type === "infinity"))
        throw new RangeError("Amount exceeds Intl range");
      return parts.map(({ value: part }) => part).join("");
    },
    date: date.format,
    time: time.format,
    dateTime: dateTime.format,
    relativeTime: relative.format.bind(relative),
    pluralCategory: plural.select.bind(plural),
  };
}

// KY long-date forms from full ICU for browsers without ky-KG date data.
const kyMonths = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
] as const;

/** Calendar date from HTMLInputElement.valueAsDate (midnight UTC). */
export function formatInputDate(language: Language, date: Date): string {
  const locale = localeByLanguage[language];
  if (!Number.isFinite(date.getTime())) throw new RangeError("Invalid date");
  if (Intl.DateTimeFormat.supportedLocalesOf(locale).length) {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(date);
  }
  if (language === "ky") {
    const month = kyMonths[date.getUTCMonth()];
    return `${date.getUTCFullYear()}-ж., ${date.getUTCDate()}-${month}`;
  }
  throw new RangeError(`Runtime Intl lacks date data for ${locale}`);
}

export const localeByLanguage = { ru: "ru-KG", ky: "ky-KG" } as const;
export type Language = keyof typeof localeByLanguage;
export type Locale = (typeof localeByLanguage)[Language];
export const defaultLanguage: Language = "ru";
export const currency = "KGS";
export const businessTimeZone = "Asia/Bishkek";
export const languageCookie = "bc-language";

// An authenticated profile adapter can implement this contract later.
export interface LanguagePreferenceStore {
  read(): Promise<Language | null>;
  write(language: Language): Promise<void>;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && Object.hasOwn(localeByLanguage, value);
}

export function resolveLanguage(
  cookie: unknown,
  acceptLanguage: string | null,
): Language {
  if (isLanguage(cookie)) return cookie;
  if (!acceptLanguage) return defaultLanguage;

  const preferences = acceptLanguage.split(",").flatMap((range) => {
    const match =
      /^([a-z]{2,8}(?:-[a-z0-9]{1,8})*|\*)(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(
        range.trim(),
      );
    const tag = match?.[1];
    if (!tag) return [];
    const base = tag.toLowerCase().split("-")[0];
    const quality = Number(match[2] ?? 1);
    return isLanguage(base) && quality > 0 ? [{ language: base, quality }] : [];
  });
  preferences.sort((a, b) => b.quality - a.quality);
  return preferences[0]?.language ?? defaultLanguage;
}

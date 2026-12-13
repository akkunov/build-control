export const themePreferenceCookie = "bc-theme";
export const themePreferences = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof themePreferences)[number];
export type Theme = Exclude<ThemePreference, "system">;
export const themeMedia = "(prefers-color-scheme: dark)";

export function parseThemePreference(value: unknown): ThemePreference {
  return value === "dark" || value === "light" ? value : "system";
}

export function resolveTheme(
  preference: ThemePreference,
  dark: boolean,
): Theme {
  return preference === "system" ? (dark ? "dark" : "light") : preference;
}

// Runs in the document head before any body content can paint. No request data
// is interpolated into the script; the server resolves and validates the cookie.
export const themeBootstrap = `if (document.documentElement.dataset.themePreference === "system") {
  document.documentElement.dataset.theme = matchMedia(${JSON.stringify(themeMedia)}).matches ? "dark" : "light";
}`;

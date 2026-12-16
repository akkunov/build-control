"use client";

import { Icon } from "@build-control/ui";
import { icon_moon, icon_settings, icon_sun } from "@build-control/ui/icons";
import { useState } from "react";
import {
  parseThemePreference,
  themePreferenceCookie,
  themePreferences,
  type ThemePreference,
} from "@build-control/ui/theme";
import { useDocumentTheme } from "@build-control/ui/theme-client";

export function ThemeControl({
  initial,
  label,
  options,
  compact = false,
}: {
  initial: ThemePreference;
  label: string;
  options: Record<ThemePreference, string>;
  compact?: boolean;
}) {
  const [preference, setPreference] = useState(initial);
  useDocumentTheme(preference);

  const icons = { system: icon_settings, light: icon_sun, dark: icon_moon };

  function changeTheme(next: ThemePreference) {
    document.cookie =
      themePreferenceCookie +
      "=" +
      next +
      "; Path=/; Max-Age=31536000; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
    setPreference(next);
  }

  const nextTheme = {
    system: "dark",
    dark: "light",
    light: "system",
  } as const;
  const next = nextTheme[preference];
  const description =
    label + ": " + options[preference] + " → " + options[next];

  if (compact) {
    return (
      <button
        type="button"
        data-compact="theme"
        data-preference={preference}
        aria-label={description}
        title={description}
        onClick={() => changeTheme(next)}
      >
        <Icon icon={icons[preference]} size={20} decorative />
      </button>
    );
  }

  return (
    <label>
      <span>{label}</span>{" "}
      <select
        name={themePreferenceCookie}
        value={preference}
        onChange={(event) =>
          changeTheme(parseThemePreference(event.currentTarget.value))
        }
      >
        {themePreferences.map((option) => (
          <option key={option} value={option}>
            {options[option]}
          </option>
        ))}
      </select>
    </label>
  );
}

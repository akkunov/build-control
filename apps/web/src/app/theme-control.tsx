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

  return (
    <label data-compact={compact || undefined}>
      {compact ? (
        <span aria-hidden="true">
          <Icon icon={icons[preference]} size={20} decorative />
        </span>
      ) : (
        <span>{label}</span>
      )}{" "}
      <select
        aria-label={compact ? label : undefined}
        title={compact ? options[preference] : undefined}
        name={themePreferenceCookie}
        value={preference}
        onChange={(event) => {
          const next = parseThemePreference(event.currentTarget.value);
          document.cookie =
            themePreferenceCookie +
            "=" +
            next +
            "; Path=/; Max-Age=31536000; SameSite=Lax" +
            (location.protocol === "https:" ? "; Secure" : "");
          setPreference(next);
        }}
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

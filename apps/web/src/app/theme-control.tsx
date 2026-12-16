"use client";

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
}: {
  initial: ThemePreference;
  label: string;
  options: Record<ThemePreference, string>;
}) {
  const [preference, setPreference] = useState(initial);
  useDocumentTheme(preference);

  return (
    <label>
      <span>{label}</span>{" "}
      <select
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

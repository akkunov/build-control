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
  compact = false,
}: {
  initial: ThemePreference;
  label: string;
  options: Record<ThemePreference, string>;
  compact?: boolean;
}) {
  const [preference, setPreference] = useState(initial);
  useDocumentTheme(preference);

  function change(next: ThemePreference) {
    document.cookie =
      themePreferenceCookie +
      "=" +
      next +
      "; Path=/; Max-Age=31536000; SameSite=Lax" +
      (location.protocol === "https:" ? "; Secure" : "");
    setPreference(next);
  }

  if (compact)
    return (
      <div role="group" aria-label={label}>
        {themePreferences.map((option) => (
          <button
            type="button"
            key={option}
            aria-label={options[option]}
            aria-pressed={preference === option}
            onClick={() => change(option)}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              {option === "light" ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
                </>
              ) : option === "dark" ? (
                <path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z" />
              ) : (
                <>
                  <rect x="3" y="4" width="18" height="13" rx="2" />
                  <path d="M12 17v4m-4 0h8" />
                </>
              )}
            </svg>
          </button>
        ))}
      </div>
    );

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

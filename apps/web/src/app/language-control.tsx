"use client";

import {
  isLanguage,
  localeByLanguage,
  type Language,
} from "@build-control/i18n/locale";
import { useEffect, useState, useTransition } from "react";
import { saveLanguage } from "./language-action";

const names = { ru: "Русский", ky: "Кыргызча" } satisfies Record<
  Language,
  string
>;
const languages = Object.keys(names).filter(isLanguage);

export function LanguageControl({
  language,
  label,
  error,
}: {
  language: Language;
  label: string;
  error: string;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.documentElement.lang = localeByLanguage[language];
  }, [language]);

  return (
    <div>
      <label>
        <span>{label}</span>{" "}
        <select
          value={language}
          disabled={pending}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (!isLanguage(next)) return;
            setFailed(false);
            startTransition(async () => {
              try {
                setFailed(!(await saveLanguage(next)));
              } catch {
                setFailed(true);
              }
            });
          }}
        >
          {languages.map((option) => (
            <option key={option} lang={localeByLanguage[option]} value={option}>
              {names[option]}
            </option>
          ))}
        </select>
      </label>
      {failed && <p role="alert">{error}</p>}
    </div>
  );
}

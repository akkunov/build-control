"use client";

import { useLayoutEffect } from "react";
import { resolveTheme, themeMedia, type ThemePreference } from "./theme";

export function applyTheme(preference: ThemePreference, dark: boolean) {
  const root = document.documentElement;
  root.dataset.themePreference = preference;
  root.dataset.theme = resolveTheme(preference, dark);
}

export function useDocumentTheme(preference: ThemePreference) {
  useLayoutEffect(() => {
    const media = matchMedia(themeMedia);
    const update = () => applyTheme(preference, media.matches);
    update();
    if (preference !== "system") return;
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [preference]);
}

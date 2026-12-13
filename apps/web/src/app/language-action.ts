"use server";

import {
  isLanguage,
  languageCookie,
  type Language,
} from "@build-control/i18n/locale";
import { cookies } from "next/headers";

export async function saveLanguage(language: Language): Promise<boolean> {
  if (!isLanguage(language)) return false;
  (await cookies()).set(languageCookie, language, {
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}

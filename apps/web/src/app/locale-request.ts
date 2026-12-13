import { languageCookie, resolveLanguage } from "@build-control/i18n/locale";
import { cookies, headers } from "next/headers";
import { cache } from "react";

export const requestLanguage = cache(async () => {
  const [cookieStore, requestHeaders] = await Promise.all([
    cookies(),
    headers(),
  ]);
  return resolveLanguage(
    cookieStore.get(languageCookie)?.value,
    requestHeaders.get("accept-language"),
  );
});

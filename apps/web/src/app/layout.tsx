import { domainOrigins } from "@build-control/contracts/auth";
import { CabinetLayout } from "../widgets/shell/shell";
import { DateLanguage } from "./date-field";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import {
  parseThemePreference,
  resolveTheme,
  themeBootstrap,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { localeByLanguage } from "@build-control/i18n/locale";
import { getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "./locale-request";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslator(await requestLanguage(), "common");
  return {
    title: await translate("title"),
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const preference = parseThemePreference(
    (await cookies()).get(themePreferenceCookie)?.value,
  );
  const domains = domainOrigins(
    process.env.BC_BUSINESS_ORIGIN,
    process.env.BC_ADMIN_ORIGIN,
  );
  return (
    <html
      data-business-origin={domains?.business}
      data-admin-origin={domains?.admin}
      lang={localeByLanguage[await requestLanguage()]}
      data-theme={resolveTheme(preference, false)}
      data-theme-preference={preference}
      suppressHydrationWarning={preference === "system"}
    >
      <head>
        {preference === "system" && (
          <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        )}
      </head>
      <body>
        <DateLanguage value={await requestLanguage()}>
          <CabinetLayout>{children}</CabinetLayout>
        </DateLanguage>
      </body>
    </html>
  );
}

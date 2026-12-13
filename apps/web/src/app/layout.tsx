import type { Metadata } from "next";
import type { ReactNode } from "react";
import { localeByLanguage } from "@build-control/i18n/locale";
import { getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "./locale-request";
import "../../../../packages/design-tokens/tokens.css";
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
  return (
    <html lang={localeByLanguage[await requestLanguage()]}>
      <body>{children}</body>
    </html>
  );
}

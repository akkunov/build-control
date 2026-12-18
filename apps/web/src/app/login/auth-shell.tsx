import type { ReactNode } from "react";
import { getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { AuthBoundary } from "./auth-boundary";

export async function AuthShell({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: ReactNode;
}) {
  const t = await getTranslator(await requestLanguage(), "auth");
  return (
    <AuthBoundary
      admin={admin}
      labels={{
        deniedTitle: await t("deniedTitle"),
        deniedBody: await t("deniedBody"),
        deniedHelp: await t("deniedHelp"),
        home: await t("home"),
        connectionTitle: await t("connectionTitle"),
        connectionBody: await t("connectionBody"),
        offlineTitle: await t("offlineTitle"),
        offlineBody: await t("offlineBody"),
        unreachable: await t("unreachable"),
        reconnecting: await t("reconnecting"),
        checkingConnection: await t("checkingConnection"),
        checkConnection: await t("checkConnection"),
        connected: await t("connected"),
        connectedBody: await t("connectedBody"),
        expired: await t("expired"),
        expiredBody: await t("expiredBody"),
        signInAgain: await t("signInAgain"),
        brand: await t("brand"),
        tagline: await t("tagline"),
        footer: await t("footer"),
        unavailable: await t("unavailable"),
      }}
    >
      {children}
    </AuthBoundary>
  );
}

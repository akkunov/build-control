import { AuthShell } from "../login/auth-shell";
import { getTranslator } from "@build-control/i18n/messages";
import { cookies } from "next/headers";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { LanguageControl } from "../language-control";
import { ThemeControl } from "../theme-control";
import { requestLanguage } from "../locale-request";
import { AdminPanel, type AdminLabels } from "./admin-panel";
import type { AuthFrameProps } from "../login/auth-frame";

export default async function AdminPage() {
  const language = await requestLanguage();
  const admin = await getTranslator(language, "admin");
  const auth = await getTranslator(language, "auth");
  const common = await getTranslator(language, "common");
  const design = await getTranslator(language, "design");
  const labels: AdminLabels = {
    title: await admin("title"),
    description: await admin("description"),
    protectedAccess: await admin("protectedAccess"),
    otp: await admin("otp"),
    otpHelp: await admin("otpHelp"),
    otpError: await admin("otpError"),
    verifyOtp: await admin("verifyOtp"),
    personal: await admin("personal"),
    handoff: await admin("handoff"),
    localOnly: await admin("localOnly"),
    users: await admin("users"),
    organizations: await admin("organizations"),
    organization: await admin("organization"),
    chooseOrganization: await admin("chooseOrganization"),
    create: await admin("create"),
    name: await admin("name"),
    roles: await admin("roles"),
    dir: await admin("dir"),
    eng: await admin("eng"),
    brg: await admin("brg"),
    wh: await admin("wh"),
    active: await admin("active"),
    inactive: await admin("inactive"),
    selectUser: await admin("selectUser"),
    noUsers: await admin("noUsers"),
    noOrganizations: await admin("noOrganizations"),
    roleChange: await admin("roleChange"),
    deactivate: await admin("deactivate"),
    revoke: await admin("revoke"),
    issue: await admin("issue"),
    code: await admin("code"),
    codeNotice: await admin("codeNotice"),
    clearCode: await admin("clearCode"),
    recover: await admin("recover"),
    newPassword: await admin("newPassword"),
    back: await admin("back"),
    done: await admin("done"),
    confirm: await admin("confirm"),
    verified: await admin("verified"),
    nextUsers: await admin("nextUsers"),
    nextOrganizations: await admin("nextOrganizations"),
    firstPage: await admin("firstPage"),
    refresh: await admin("refresh"),
    currentRoles: await admin("currentRoles"),
    noRoles: await admin("noRoles"),
    actionError: await admin("actionError"),
    recoveryDone: await admin("recoveryDone"),
    emailPlaceholder: await auth("emailPlaceholder"),
    passwordPlaceholder: await auth("passwordPlaceholder"),
    showPassword: await auth("showPassword"),
    hidePassword: await auth("hidePassword"),
    checking: await auth("checking"),
    email: await auth("email"),
    password: await auth("password"),
    submit: await auth("submit"),
    logout: await auth("logout"),
    httpsRequired: await auth("httpsRequired"),
    unavailable: await auth("unavailable"),
    invalid: await auth("invalid"),
    limited: await auth("limited"),
    invalidRequest: await auth("invalidRequest"),
    retry: await auth("retry"),
  };
  const preference = parseThemePreference(
    (await cookies()).get(themePreferenceCookie)?.value,
  );
  const frameLabels: AuthFrameProps["labels"] = {
    brand: await auth("brand"),
    tagline: await auth("tagline"),
    eyebrow: await auth("eyebrow"),
    heroTitle: await auth("heroTitle"),
    heroDescription: await auth("heroDescription"),
    help: process.env.BC_ADMIN_ORIGIN
      ? await admin("deviceHelp")
      : await auth("help"),
    footer: await auth("footer"),
  };
  return (
    <AuthShell admin>
      <AdminPanel
        configured={Boolean(process.env.BC_ADMIN_ORIGIN)}
        labels={labels}
        presentation={{
          title: await auth("title"),
          description: process.env.BC_ADMIN_ORIGIN
            ? await admin("title")
            : await auth("description"),
          labels: frameLabels,
          preferences: (
            <>
              {" "}
              <LanguageControl
                compact
                language={language}
                label={await common("language")}
                error={await common("languageError")}
              />
              <ThemeControl
                compact
                initial={preference}
                label={await design("theme")}
                options={{
                  system: await design("system"),
                  light: await design("light"),
                  dark: await design("dark"),
                }}
              />
            </>
          ),
        }}
      />
    </AuthShell>
  );
}

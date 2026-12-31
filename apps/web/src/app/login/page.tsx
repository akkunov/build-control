import { AuthShell } from "./auth-shell";
import { getTranslator } from "@build-control/i18n/messages";
import { cookies } from "next/headers";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { LanguageControl } from "../language-control";
import { ThemeControl } from "../theme-control";
import { requestLanguage } from "../locale-request";
import { LoginForm, type LoginLabels } from "./login-form";
import { AuthFrame, type AuthFrameProps } from "./auth-frame";

export default async function LoginPage() {
  const language = await requestLanguage();
  const auth = await getTranslator(language, "auth");
  const common = await getTranslator(language, "common");
  const design = await getTranslator(language, "design");
  const admin = await getTranslator(language, "admin");
  const labels: LoginLabels = {
    recover: await admin("recover"),
    recoveryHelp: await admin("recoveryHelp"),
    code: await admin("code"),
    back: await admin("back"),
    recoveryDone: await admin("recoveryDone"),
    badRecovery: await admin("badRecovery"),
    emailPlaceholder: await auth("emailPlaceholder"),
    passwordPlaceholder: await auth("passwordPlaceholder"),
    showPassword: await auth("showPassword"),
    hidePassword: await auth("hidePassword"),
    emailRequired: await auth("emailRequired"),
    passwordRequired: await auth("passwordRequired"),
    checking: await auth("checking"),
    email: await auth("email"),
    password: await auth("password"),
    submit: await auth("submit"),
    logout: await auth("logout"),
    revokeAll: await auth("revokeAll"),
    httpsRequired: await auth("httpsRequired"),
    unavailable: await auth("unavailable"),
    invalid: await auth("invalid"),
    limited: await auth("limited"),
    invalidRequest: await auth("invalidRequest"),
    retry: await auth("retry"),
    signedIn: await auth("signedIn"),
    scopePending: await auth("scopePending"),
    homeTitle: language === "ky" ? "Башкы бет" : "Главная",
    inboxTitle: language === "ky" ? "Билдирмелер" : "Уведомления",
    reportsTitle: language === "ky" ? "Отчёттор" : "Отчёты",
    storageTitle: language === "ky" ? "Кампалар" : "Склады",
    brigadesTitle:
      language === "ky" ? "Бригадалар жана тапшырмалар" : "Бригады и задания",
    projectTitle: await (
      await getTranslator(language, "navigation")
    )("projects"),
    accessTitle: await (await getTranslator(language, "access"))("title"),
    changePassword: await auth("changePassword"),
    currentPassword: await auth("currentPassword"),
    newPassword: await auth("newPassword"),
    confirmPassword: await auth("confirmPassword"),
    passwordChangeNotice: await auth("passwordChangeNotice"),
    passwordChanged: await auth("passwordChanged"),
    cancelPasswordChange: await auth("cancelPasswordChange"),
    invalidCurrent: await auth("invalidCurrent"),
    passwordMismatch: await auth("passwordMismatch"),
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
    help: process.env.BC_BUSINESS_ORIGIN
      ? await admin("employeeHelp")
      : await auth("help"),
    footer: await auth("footer"),
  };
  return (
    <AuthShell>
      <AuthFrame
        title={await auth("title")}
        description={await auth("description")}
        labels={frameLabels}
        preferences={
          <>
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
        }
      >
        <LoginForm
          configured={Boolean(process.env.BC_BUSINESS_ORIGIN)}
          labels={labels}
        />
      </AuthFrame>
    </AuthShell>
  );
}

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
import styles from "./login.module.css";

export default async function LoginPage() {
  const language = await requestLanguage();
  const auth = await getTranslator(language, "auth");
  const common = await getTranslator(language, "common");
  const design = await getTranslator(language, "design");
  const labels: LoginLabels = {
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

  return (
    <main className={`${styles.page} bc-type-auth-body-default`}>
      <div className={styles.preferences}>
        <LanguageControl
          language={language}
          label={await common("language")}
          error={await common("languageError")}
        />
        <ThemeControl
          initial={preference}
          label={await design("theme")}
          options={{
            system: await design("system"),
            light: await design("light"),
            dark: await design("dark"),
          }}
        />
      </div>
      <section className={styles.card} aria-labelledby="login-title">
        <p className="bc-type-auth-body-emphasis">{await auth("brand")}</p>
        <h1 id="login-title" className="bc-type-auth-heading-page">
          {await auth("title")}
        </h1>
        <p className={styles.description}>{await auth("description")}</p>
        <LoginForm labels={labels} />
      </section>
    </main>
  );
}

import { cookies } from "next/headers";
import { getTranslator } from "@build-control/i18n/messages";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { requestLanguage } from "../locale-request";
import { ProfilePanel } from "./panel";

export default async function ProfilePage() {
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const auth = await getTranslator(language, "auth");
  const design = await getTranslator(language, "design");
  const common = await getTranslator(language, "common");
  return (
    <ProfilePanel
      language={language}
      initial={parseThemePreference(
        (await cookies()).get(themePreferenceCookie)?.value,
      )}
      theme={{
        system: await design("system"),
        dark: await design("dark"),
        light: await design("light"),
      }}
      strings={{
        showPassword: await auth("showPassword"),
        hidePassword: await auth("hidePassword"),
        changePassword: await auth("changePassword"),
        currentPassword: await auth("currentPassword"),
        newPassword: await auth("newPassword"),
        confirmPassword: await auth("confirmPassword"),
        passwordChangeNotice: await auth("passwordChangeNotice"),
        passwordChanged: await auth("passwordChanged"),
        invalidCurrent: await auth("invalidCurrent"),
        limited: await auth("limited"),
        passwordMismatch: await auth("passwordMismatch"),
        languageError: await common("languageError"),
      }}
      shell={{
        brand: await a("shellBrand"),
        navigation: await a("shellNavigation"),
        more: await a("shellMore"),
        collapse: await a("shellCollapse"),
        expand: await a("shellExpand"),
        skip: await a("shellSkip"),
      }}
    />
  );
}

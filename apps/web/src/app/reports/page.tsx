import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Reports } from "./reports";
export default async function ReportsPage() {
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR } = await accessLabels(language);
  return (
    <Reports
      language={language}
      nav={{ settings, projects, account, DIR }}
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

import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Requests } from "./requests";
export default async function RequestsPage() {
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR, forbidden } =
    await accessLabels(language);
  return (
    <Requests
      language={language}
      nav={{ settings, projects, account, DIR, forbidden }}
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

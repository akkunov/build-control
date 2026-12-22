import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Catalog } from "./catalog";
export default async function CatalogPage() {
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR, forbidden } =
    await accessLabels(language);
  return (
    <Catalog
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

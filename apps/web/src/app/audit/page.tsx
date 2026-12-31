import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { AuditPanel } from "./panel";

export default async function AuditPage() {
  const language = await requestLanguage();
  const a11y = await getTranslator(language, "accessibility");
  return (
    <AuditPanel
      language={language}
      labels={await accessLabels(language)}
      shellLabels={{
        brand: await a11y("shellBrand"),
        navigation: await a11y("shellNavigation"),
        more: await a11y("shellMore"),
        collapse: await a11y("shellCollapse"),
        expand: await a11y("shellExpand"),
        skip: await a11y("shellSkip"),
      }}
    />
  );
}

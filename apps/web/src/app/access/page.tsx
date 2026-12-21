import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { DirectoryPanel } from "./panel";

export default async function AccessPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const language = await requestLanguage();
  const a11y = await getTranslator(language, "accessibility");
  return (
    <DirectoryPanel
      language={language}
      labels={await accessLabels(language)}
      historyView={(await searchParams).view === "history"}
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

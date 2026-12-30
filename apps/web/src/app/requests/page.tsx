import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Requests } from "./requests";
import { Approvals } from "./approvals";
export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{
    group?: string;
    source?: string;
    view?: string;
    tenant?: string;
  }>;
}) {
  const params = await searchParams;
  const Page =
    params.view === "register" || params.group || params.source
      ? Requests
      : Approvals;
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR, forbidden } =
    await accessLabels(language);
  return (
    <Page
      key={[params.tenant, params.group, params.source].join(":")}
      source={typeof params.source === "string" ? params.source : ""}
      group={typeof params.group === "string" ? params.group : ""}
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

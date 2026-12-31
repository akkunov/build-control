import { accessLabels, getTranslator } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Storage } from "./storage";
import { isSupplyView } from "../../widgets/shell/supply-routes";
import { SupplyWorkspace } from "./supply/workspace";
export default async function StoragePage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; view?: string; document?: string }>;
}) {
  const { tenant = "", view, document: selected } = await searchParams;
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR } = await accessLabels(language);
  const props = {
    language,
    nav: { settings, projects, account, DIR },
    shell: {
      brand: await a("shellBrand"),
      navigation: await a("shellNavigation"),
      more: await a("shellMore"),
      collapse: await a("shellCollapse"),
      expand: await a("shellExpand"),
      skip: await a("shellSkip"),
    },
  };
  return isSupplyView(view) ? (
    <SupplyWorkspace
      key={[tenant, view, selected].join("/")}
      tenant={tenant}
      view={view}
      {...props}
    />
  ) : (
    <Storage {...props} />
  );
}

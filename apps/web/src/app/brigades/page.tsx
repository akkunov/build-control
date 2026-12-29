import {
  projectLabels,
  accessLabels,
  getTranslator,
} from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { isWorkView } from "../../widgets/shell/work-routes";
import { Brigades } from "./board";
import { WorkIndex } from "./index/work-index";

export default async function BrigadesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; tenant?: string }>;
}) {
  const [language, { view, tenant = "" }] = await Promise.all([
    requestLanguage(),
    searchParams,
  ]);
  const [a, { settings, projects, account, DIR }] = await Promise.all([
    getTranslator(language, "accessibility"),
    accessLabels(language),
  ]);
  const [brand, navigation, more, collapse, expand, skip] = await Promise.all([
    a("shellBrand"),
    a("shellNavigation"),
    a("shellMore"),
    a("shellCollapse"),
    a("shellExpand"),
    a("shellSkip"),
  ]);
  const props = {
    language,
    nav: { settings, projects, account, DIR },
    shell: { brand, navigation, more, collapse, expand, skip },
  };
  return isWorkView(view) ? (
    <WorkIndex key={view + tenant} view={view} tenant={tenant} {...props} />
  ) : (
    <Brigades {...props} labels={await projectLabels(language)} />
  );
}

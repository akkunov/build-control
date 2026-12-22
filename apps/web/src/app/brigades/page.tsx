import {
  projectLabels,
  accessLabels,
  getTranslator,
} from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Brigades } from "./board";
export default async function BrigadesPage() {
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR } = await accessLabels(language);
  return (
    <Brigades
      labels={await projectLabels(language)}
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

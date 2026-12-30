import {
  projectLabels,
  accessLabels,
  getTranslator,
} from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { Projects } from "./projects";
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; project?: string; status?: string }>;
}) {
  const params = await searchParams;
  const language = await requestLanguage();
  const a = await getTranslator(language, "accessibility");
  const { settings, projects, account, DIR, forbidden } =
    await accessLabels(language);
  return (
    <Projects
      key={[params.tenant, params.project, params.status].join(":")}
      language={language}
      labels={await projectLabels(language)}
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

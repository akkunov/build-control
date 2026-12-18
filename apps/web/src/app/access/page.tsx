import { accessLabels } from "@build-control/i18n/messages";
import { requestLanguage } from "../locale-request";
import { DirectoryPanel } from "./panel";

export default async function AccessPage() {
  return (
    <DirectoryPanel labels={await accessLabels(await requestLanguage())} />
  );
}

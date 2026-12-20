import { requestLanguage } from "../locale-request";
import { Brigades } from "./board";
export default async function Page() {
  return <Brigades language={await requestLanguage()} />;
}

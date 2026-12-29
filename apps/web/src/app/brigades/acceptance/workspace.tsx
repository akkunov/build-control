import { useMemo, useSyncExternalStore } from "react";
import type { WorkView } from "../../../widgets/shell/work-routes";
import type { Model } from "../index/model";
import { acceptanceModel, inspectHref, submitHref } from "./model";
import { Queue } from "./queue";
import { Results } from "./results";
import { Detail } from "./detail";
function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
const fragment = () => window.location.hash;
export function AcceptanceWorkspace({
  m,
  view,
  saved,
}: {
  m: Model;
  view: WorkView;
  saved: (message: string) => void;
}) {
  const data = useMemo(() => acceptanceModel(m), [m]);
  const hash = useSyncExternalStore(subscribe, fragment, () => "");
  const review = hash.startsWith("#inspect-")
    ? data.reviews.find((r) => inspectHref(r) === hash)
    : undefined;
  const task =
    review?.task ??
    (hash.startsWith("#submit-") && data.mine
      ? m.tasks.find((t) => submitHref(t) === hash)
      : undefined);
  if (task)
    return (
      <Detail
        key={hash}
        m={data}
        t={task}
        review={review}
        saved={(msg) => {
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search,
          );
          saved(msg);
        }}
      />
    );
  if (hash.startsWith("#inspect-") || hash.startsWith("#submit-"))
    return (
      <>
        <h1>{m.l[view]}</h1>
        <p role="alert">{data.copy.changed}</p>
        <a href="#">{data.copy.previous}</a>
      </>
    );
  return view === "results" || view === "progress" ? (
    <Results m={data} />
  ) : (
    <Queue m={data} initial={view === "defects" ? "issues" : "queue"} />
  );
}

import { useState, useEffect, useRef } from "react";
import { access } from "../../login/auth-request";
import type { Context, Event } from "./model";
import { Comparison } from "./records";
import styles from "./inventory.module.css";
import s from "../../work/work.module.css";

export function pendingKey(m: Context) {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(m.key) ?? "null");
    if (
      data &&
      typeof data === "object" &&
      "pending" in data &&
      typeof data.pending === "string" &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(data.pending)
    )
      return data.pending;
  } catch {
    /* Storage may be disabled. */
  }
  return "";
}

export function Receipt({
  m,
  commandKey,
  absent,
  done,
}: {
  m: Context;
  commandKey: string;
  absent: () => void;
  done: () => void;
}) {
  const [busy, wait] = useState(false),
    [error, tell] = useState(""),
    [found, record] = useState<{ event: Event; opening: boolean }>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { l, d, house } = m;
  async function verify() {
    if (busy) return;
    if (!navigator.onLine) return tell(l.offline);
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    tell("");
    try {
      const response = await access.queryStorage(
        {
          tenantId: d.tenantId,
          viewRole: "WH",
          countDetails: true,
          countProbe: { warehouseId: house.id, commandKey },
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!response.ok)
        return tell(
          response.status === 401 || response.status === 403
            ? l.denied
            : l.unknown,
        );
      const count = response.data.counts.find(
        (x) => x.warehouseId === house.id,
      );
      if (!count?.canCount || !count.details) return tell(l.denied);
      const version = count.details.recordedVersion;
      if (version !== null) {
        const event = count.history.find(
          (e) => e.version === version && e.kind === "COUNT_ZONE",
        );
        if (!event) return tell(l.conflict);
        record({
          event,
          opening: count.history.some(
            (e) => e.sessionId === event.sessionId && e.mode === "OPENING",
          ),
        });
        try {
          if (pendingKey(m) === commandKey) sessionStorage.removeItem(m.key);
        } catch {
          /* Read-only storage. */
        }
        return;
      }
      const active = count.zones.find((x) => x.stage === "COUNTING");
      if (
        !count.details.active ||
        !active ||
        [count.sessionId, active.locationId, count.version].join(":") !==
          m.stamp
      )
        return tell(l.conflict);
      absent();
    } catch {
      if (!controller.signal.aborted) tell(l.unknown);
    } finally {
      if (!controller.signal.aborted) wait(false);
    }
  }
  return (
    <div className={styles.note} data-count-receipt="">
      {found ? (
        <>
          <strong role="status">{l.receipt}</strong>
          <p>
            {[found.event.document, found.event.location, found.event.at].join(
              " · ",
            )}
          </p>
          {found.event.lines?.length ? (
            <Comparison
              m={m}
              lines={found.event.lines}
              opening={found.opening}
            />
          ) : (
            <p>{l.emptyVerified}</p>
          )}
          <button type="button" className={s.primary} onClick={() => done()}>
            {l.retry}
          </button>
        </>
      ) : (
        <>
          <p>{l.awaitingReply}</p>
          <button
            type="button"
            disabled={busy}
            className={s.primary}
            onClick={verify}
          >
            {l.lookup}
          </button>
          {error && <p role="alert">{error}</p>}
          {error === l.conflict || error === l.denied ? (
            <button type="button" onClick={() => done()}>
              {l.retry}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

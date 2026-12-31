"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Icon } from "@build-control/ui";
import {
  icon_lock,
  icon_wifi_off,
  icon_wifi,
  icon_refresh_cw,
  icon_log_in,
} from "@build-control/ui/icons";
import { Brand } from "./auth-frame";
import { AuthInterruption, trustedHttps, readSession } from "./auth-request";
import styles from "./auth-boundary.module.css";

type State = AuthInterruption["state"] | "checking" | "connected";
type Labels = Record<
  | "deniedTitle"
  | "deniedBody"
  | "deniedHelp"
  | "home"
  | "connectionTitle"
  | "connectionBody"
  | "offlineTitle"
  | "offlineBody"
  | "unreachable"
  | "reconnecting"
  | "checkingConnection"
  | "checkConnection"
  | "connected"
  | "connectedBody"
  | "expired"
  | "expiredBody"
  | "signInAgain"
  | "brand"
  | "tagline"
  | "footer"
  | "unavailable",
  string
>;
const Guard = createContext<{
  report: (error: unknown) => boolean;
  authenticated: { current: boolean };
} | null>(null);

export function useAuthGuard(signedIn: boolean) {
  const guard = useContext(Guard);
  if (!guard) throw new Error("Missing auth boundary");
  useEffect(() => {
    guard.authenticated.current = signedIn;
  }, [guard, signedIn]);
  return guard.report;
}

export function AuthBoundary({
  admin,
  labels,
  children,
}: {
  admin: boolean;
  labels: Labels;
  children: ReactNode;
}) {
  const [state, setState] = useState<State | null>(null);
  const authenticated = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state && state !== "checking") heading.current?.focus();
  }, [state]);
  const probe = useRef<AbortController | null>(null);
  const report = useCallback((error: unknown) => {
    if (!(error instanceof AuthInterruption)) return false;
    setState(error.state);
    return true;
  }, []);
  const check = useCallback(async () => {
    if (probe.current) return;
    const controller = new AbortController();
    probe.current = controller;
    setState("checking");
    try {
      const session = await readSession(controller.signal, admin);
      if (controller.signal.aborted) return;
      if (session.kind === "anonymous" && authenticated.current)
        setState("expired");
      else if (session.kind === "authenticated" || session.kind === "anonymous")
        setState("connected");
      else setState("unreachable");
    } catch (error) {
      if (!controller.signal.aborted && !report(error)) setState("unreachable");
    } finally {
      if (probe.current === controller) probe.current = null;
    }
  }, [admin, report]);
  useEffect(() => {
    if (!trustedHttps(admin)) return;
    function disconnect() {
      probe.current?.abort();
      probe.current = null;
      setState("offline");
    }
    if (!navigator.onLine) disconnect();
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("offline", disconnect);
      probe.current?.abort();
    };
  }, [admin]);
  useEffect(() => {
    if (state !== "offline" && state !== "unreachable") return;
    function reconnect() {
      void check();
    }
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [state, check]);

  // Unmount the whole form/directory on interruption. A return always mounts
  // a fresh session reader, never the previous user's data or a pending write.
  if (!state)
    return (
      <Guard.Provider value={{ report, authenticated }}>
        {children}
      </Guard.Provider>
    );
  const denied = state === "denied";
  const expired = state === "expired";
  const checking = state === "checking";
  const connected = state === "connected";
  const home = () => {
    authenticated.current = false;
    setState(null);
  };
  const title = expired
    ? labels.expired
    : checking
      ? labels.reconnecting
      : connected
        ? labels.connected
        : state === "offline"
          ? labels.offlineTitle
          : labels.unreachable;
  const body = expired
    ? labels.expiredBody
    : checking
      ? labels.checkingConnection
      : connected
        ? labels.connectedBody
        : state === "offline"
          ? labels.offlineBody
          : labels.unavailable;
  const icon = expired
    ? icon_log_in
    : checking
      ? icon_refresh_cw
      : connected
        ? icon_wifi
        : icon_wifi_off;
  return (
    <main
      className={styles.page + " bc-type-auth-body-default"}
      data-view={denied ? "denied" : "connection"}
    >
      <header>
        <Brand labels={labels} />
      </header>
      {denied ? (
        <section className={styles.denied}>
          <strong className="bc-type-auth-display-kpi">403</strong>
          <div className={styles.card}>
            <Icon icon={icon_lock} decorative />
            <h1
              tabIndex={-1}
              ref={heading}
              className="bc-type-auth-heading-card"
            >
              {labels.deniedTitle}
            </h1>
            <p>{labels.deniedBody}</p>
            <Button onClick={home}>{labels.home}</Button>
          </div>
          <p>{labels.deniedHelp}</p>
        </section>
      ) : (
        <section className={styles.connection}>
          <div>
            <h1
              tabIndex={-1}
              ref={heading}
              className="bc-type-auth-heading-page"
            >
              {labels.connectionTitle}
            </h1>
            <p>{labels.connectionBody}</p>
          </div>
          <div className={styles.notice} data-state={state}>
            <div role="status" aria-atomic="true">
              <Icon icon={icon} decorative />
              <div>
                <strong className="bc-type-auth-body-emphasis">{title}</strong>
                <p className="bc-type-auth-caption">{body}</p>
              </div>
            </div>
            {expired || connected ? (
              <Button onClick={home}>
                {expired ? labels.signInAgain : labels.home}
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={checking}
                onClick={() => void check()}
              >
                {labels.checkConnection}
              </Button>
            )}
          </div>
        </section>
      )}
      <footer className="bc-type-auth-caption">{labels.footer}</footer>
    </main>
  );
}

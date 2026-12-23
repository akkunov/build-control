"use client";
import { useRef, useState, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import s from "./director-detail.module.css";

type Props = {
  language: string;
  title: string;
  subtitle: string;
  label?: string;
  left: ReactNode;
  children: ReactNode;
  notice?: string;
};
export function DirectorDetail({
  language,
  title,
  subtitle,
  label,
  left,
  children,
  notice,
}: Props) {
  const [host, show] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const back = language === "ky" ? "Артка" : "Назад";
  useEffect(() => {
    if (!host) return;
    const saved = window.scrollY;
    const origin = trigger.current;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) show(null);
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (origin?.isConnected) {
        origin.focus({ preventScroll: true });
        window.scrollTo(0, saved);
      }
    };
  }, [host]);
  useEffect(() => {
    if (host) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [host, title]);
  return (
    <>
      <button
        type="button"
        ref={trigger}
        onClick={(e) => show(e.currentTarget.closest("main"))}
      >
        {label ?? title}
      </button>
      {host &&
        createPortal(
          <article className={s.detail} data-director-detail="">
            <h1 ref={heading} tabIndex={-1}>
              {title}
            </h1>
            <small>{subtitle}</small>
            <div role="status">{notice}</div>
            <div className={s.columns}>
              <section>{left}</section>
              <section>
                {children}
                <button type="button" onClick={() => show(null)}>
                  {back}
                </button>
              </section>
            </div>
          </article>,
          host,
        )}
    </>
  );
}

import type { ReactNode } from "react";
import styles from "./login.module.css";

export type AuthFrameProps = {
  title: string;
  description: string;
  labels: Record<
    | "brand"
    | "tagline"
    | "eyebrow"
    | "heroTitle"
    | "heroDescription"
    | "help"
    | "footer",
    string
  >;
  preferences: ReactNode;
  children: ReactNode;
};

export function Brand({
  labels,
}: {
  labels: Pick<AuthFrameProps["labels"], "brand" | "tagline">;
}) {
  return (
    <div className={styles.brand}>
      <span className={styles.mark} aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2M10 6h4m-4 4h4m-4 4h4m-4 4h4M2 22h20" />
        </svg>
      </span>
      <div>
        <strong>{labels.brand}</strong>
        <span>{labels.tagline}</span>
      </div>
    </div>
  );
}

// Geometry follows the five-building illustration in AUTH-01-desktop.png.
function Buildings() {
  return (
    <svg
      className={styles.buildings}
      viewBox="0 0 512 208"
      aria-hidden="true"
      focusable="false"
    >
      {[
        { x: 8, y: 120, h: 88 },
        { x: 110, y: 61, h: 147 },
        { x: 212, y: 10, h: 198 },
        { x: 314, y: 83, h: 125 },
        { x: 416, y: 39, h: 169 },
      ].map(({ x, y, h }, i) => (
        <g key={x}>
          <rect
            x={x}
            y={y}
            width="80"
            height={h}
            rx="8"
            fill={
              i === 2
                ? "var(--bc-action-primary)"
                : "var(--bc-primitive-202e40)"
            }
          />
          {Array.from({ length: Math.floor((h - 16) / 26) }, (_, row) =>
            [0, 1].map((col) => (
              <rect
                key={`${row}-${col}`}
                x={x + 15 + col * 33}
                y={y + 15 + row * 26}
                width="18"
                height="11"
                fill={
                  i === 2
                    ? "var(--bc-primitive-17212e)"
                    : "var(--bc-action-primary)"
                }
                opacity={i === 2 ? 1 : 0.12}
              />
            )),
          )}
        </g>
      ))}
      <path
        d="M4 207H500"
        stroke="var(--bc-primitive-35465b)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function AuthFrame({
  title,
  description,
  labels,
  preferences,
  children,
}: AuthFrameProps) {
  return (
    <main className={`${styles.page} bc-type-auth-body-default`}>
      <aside className={styles.hero}>
        <Brand labels={labels} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>{labels.eyebrow}</p>
          <p className={styles.heroTitle}>{labels.heroTitle}</p>
          <p className={styles.heroDescription}>{labels.heroDescription}</p>
          <Buildings />
        </div>
        <p className={styles.edition}>
          {labels.brand}
          <span aria-hidden="true"> / 01</span>
        </p>
      </aside>
      <div className={styles.workspace}>
        <div className={styles.preferences}>{preferences}</div>
        <section className={styles.card} aria-labelledby="login-title">
          <div className={styles.mobileBrand}>
            <Brand labels={labels} />
          </div>
          <div className={styles.intro}>
            <h1 id="login-title" className="bc-type-auth-heading-page">
              {title}
            </h1>
            <p className={styles.description}>{description}</p>
          </div>
          {children}
          <p className={styles.help}>{labels.help}</p>
        </section>
        <p className={styles.footer}>{labels.footer}</p>
      </div>
    </main>
  );
}

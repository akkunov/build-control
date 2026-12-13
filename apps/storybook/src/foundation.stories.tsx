import { lazy, Suspense, use } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  tokens,
  tokenVar,
  type DesignToken,
} from "@build-control/design-tokens";
import { typography } from "@build-control/design-tokens/typography";
import { isLanguage, type Language } from "@build-control/i18n/locale";
import { getTranslator, type Key } from "@build-control/i18n/messages";
import styles from "./gallery.module.css";
import { currencyExample } from "./currency-example.generated";

const groups = {
  palette: (token: DesignToken) =>
    token.type === "COLOR" && token.css.startsWith("--bc-primitive-"),
  semantic: (token: DesignToken) =>
    token.type === "COLOR" && token.collection.includes("Semantic"),
  controls: (token: DesignToken) =>
    token.type === "COLOR" && token.collection.includes("Controls"),
  spacing: (token: DesignToken) => token.css.startsWith("--bc-space-"),
  radius: (token: DesignToken) => token.css.startsWith("--bc-radius-"),
  layout: (token: DesignToken) => token.css.startsWith("--bc-layout-"),
};
const sections = [
  "palette",
  "semantic",
  "controls",
  "typography",
  "spacing",
  "radius",
  "layout",
  "icons",
] as const;
type Section = (typeof sections)[number];
const IconGalleryContent = lazy(() => import("./icon-gallery"));

const keys = [
  ...sections,
  "theme",
  "samples",
  "sample",
  "styleSample",
  "iconExample",
] satisfies readonly Key<"design">[];
type GalleryHeading = (typeof keys)[number];
async function getCopy(language: Language) {
  const translate = await getTranslator(language, "design");
  const entries = await Promise.all(
    keys.map(async (key) => [key, await translate(key)] as const),
  );
  return new Map(entries);
}
const copy = { ru: getCopy("ru"), ky: getCopy("ky") };

function Gallery({
  sections,
  language,
  heading,
}: {
  sections: readonly Section[];
  language: Language;
  heading: GalleryHeading;
}) {
  const text = use(copy[language]);
  return (
    <main className={styles.gallery}>
      <h1 className="bc-type-auth-heading-page">{text.get(heading)}</h1>
      {sections.map((section) => (
        <section
          key={section}
          className={styles.section}
          aria-labelledby={"section-" + section}
        >
          <h2
            id={"section-" + section}
            className="bc-type-auth-heading-section"
          >
            {text.get(section)}
          </h2>
          {section === "icons" ? (
            <IconGalleryContent label={text.get("iconExample") ?? ""} />
          ) : section === "typography" ? (
            <>
              <p className="bc-type-auth-body-default">
                {text.get("sample")} {currencyExample[language]}
              </p>
              <ul className={styles.typeGrid}>
                {typography.map((type) => (
                  <li key={type.className}>
                    <code>
                      {type.source} / {type.name}
                    </code>
                    <p className={type.className}>{text.get("styleSample")}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <ul className={styles.grid}>
              {[
                ...new Map(
                  tokens
                    .filter(groups[section])
                    .map((token) => [token.css, token]),
                ).values(),
              ].map(({ css, type }) => {
                const value = tokenVar(css);
                return (
                  <li key={css}>
                    <span
                      aria-hidden
                      className={styles.swatch}
                      style={
                        type === "COLOR"
                          ? { backgroundColor: value }
                          : section === "radius"
                            ? { borderRadius: value }
                            : { inlineSize: value }
                      }
                    />
                    <code>{css}</code>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}

const meta = {
  title: "Build Control/Foundation",
  component: Gallery,
} satisfies Meta<typeof Gallery>;
export default meta;
type Story = StoryObj<typeof meta>;

function story(heading: GalleryHeading, displayed: readonly Section[]): Story {
  return {
    args: { sections: displayed, heading, language: "ru" },
    render: (args, { globals }) => (
      <Suspense fallback={null}>
        <Gallery
          {...args}
          language={isLanguage(globals.language) ? globals.language : "ru"}
        />
      </Suspense>
    ),
  };
}
export const ThemeDemonstration = story("theme", sections);
export const ColorPalette = story("palette", ["palette"]);
export const SemanticColors = story("semantic", ["semantic"]);
export const ControlColors = story("controls", ["controls"]);
export const Typography = story("typography", ["typography"]);
export const Spacing = story("spacing", ["spacing"]);
export const BorderRadius = story("radius", ["radius"]);
export const LayoutTokens = story("layout", ["layout"]);
export const IconGallery = story("icons", ["icons"]);
export const LocalizedTypography = story("samples", ["typography"]);

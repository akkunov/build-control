import { IntlMessageFormat } from "intl-messageformat";
import { defaultLanguage, localeByLanguage, type Language } from "./locale.ts";
import type { Key, Namespace, PartialCatalog } from "./catalog.ts";
export type { Key, Namespace } from "./catalog.ts";

type Arguments = {
  common: {
    greeting: { name: string };
    itemCount: { count: number };
    formatExample: { amount: string; dateTime: string };
  };
};
type ParametersFor<
  N extends Namespace,
  K extends Key<N>,
> = N extends keyof Arguments
  ? K extends keyof Arguments[N]
    ? [values: Arguments[N][K]]
    : []
  : [];

const loaders = {
  ru: () => import("./dictionaries/ru.ts"),
  ky: () => import("./dictionaries/ky.ts"),
} satisfies Record<Language, () => Promise<{ catalog: PartialCatalog }>>;
export async function projectLabels(language: Language) {
  return (await loaders[language]()).catalog.projects;
}
export type ProjectLabels = Record<Key<"projects">, string>;
export async function accessLabels(language: Language) {
  const { catalog } = await loaders[language]();
  return catalog.access;
}
export type AccessLabels = Record<Key<"access">, string>;
const compiled = new Map<string, IntlMessageFormat>();

function message<N extends Namespace>(
  catalog: PartialCatalog,
  namespace: N,
  key: Key<N>,
): string | undefined {
  const section = catalog[namespace];
  return section && Object.hasOwn(section, key) ? section[key] : undefined;
}

export async function getTranslator<N extends Namespace>(
  language: Language,
  namespace: N,
) {
  const { catalog: selected } = await loaders[language]();
  return async function translate<K extends Key<N>>(
    key: K,
    ...args: ParametersFor<N, K>
  ): Promise<string> {
    const localized = message(selected, namespace, key);
    const effectiveLanguage =
      localized === undefined ? defaultLanguage : language;
    const pattern =
      localized ??
      message((await loaders[defaultLanguage]()).catalog, namespace, key);
    if (pattern === undefined)
      throw new Error(`Missing translation: ${namespace}.${key}`);
    const id = `${effectiveLanguage}:${namespace}.${key}`;
    let formatter = compiled.get(id);
    if (!formatter) {
      formatter = new IntlMessageFormat(
        pattern,
        localeByLanguage[effectiveLanguage],
        undefined,
        { ignoreTag: true },
      );
      compiled.set(id, formatter);
    }
    const text = formatter.format(args[0]);
    if (typeof text !== "string")
      throw new Error(`Expected plain text: ${namespace}.${key}`);
    return text;
  };
}

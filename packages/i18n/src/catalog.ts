import type { catalog as source } from "./dictionaries/ru.ts";

type ReferenceCatalog = typeof source;
export type Namespace = keyof ReferenceCatalog;
export type Key<N extends Namespace> = keyof ReferenceCatalog[N] & string;
export type Catalog = {
  [N in Namespace]: Record<Key<N>, string>;
};
export type PartialCatalog = {
  [N in Namespace]?: Partial<Catalog[N]>;
};

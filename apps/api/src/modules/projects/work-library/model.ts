import type { Unit } from "../../catalog/library-units.js";

export type Group = {
  code: string;
  ru: string;
  ky: string;
  rows: readonly (readonly [
    code: string,
    unit: Unit,
    label: string,
    labelKy: string,
  ])[];
};

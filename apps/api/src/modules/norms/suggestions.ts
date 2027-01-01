import {
  byCode as materials,
  normalizeLabel,
} from "../catalog/library/index.js";
import { units } from "../catalog/library/model.js";
import { symbolKey } from "../catalog/library-units.js";
import { byCode as works } from "../projects/work-library/index.js";
import { workSelections } from "./work-materials.js";

// Stable published work codes → alternative material families. One covering
// layer, route, net volume or installed piece only. Never sum alternatives.
const links = new Map<string, Set<string>>();
function link(section: number, rows: number[], ...families: string[]) {
  for (const row of rows) {
    const code = `BC-W${String(section).padStart(2, "0")}-${String(row).padStart(3, "0")}`;
    if (links.has(code)) throw new Error("Duplicate work family");
    links.set(code, new Set(families));
  }
}
link(6, [21], "roads.geo");
link(7, [8], "sewer.drain");
link(7, [21], "roads.geo");
link(9, [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14], "concrete.ready");
link(
  12,
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  "concrete.ready",
);
link(13, [4], "precast.slab");
link(13, [16], "precast.lintel");
link(13, [21, 22], "concrete.ready");
link(17, [4], "flashing.drip");
link(17, [5], "flashing.edge");
link(17, [6], "flashing.ridge");
link(17, [7], "flashing.valley");
link(17, [14], "roof.tile");
link(17, [15], "roof.flex");
link(
  17,
  [17],
  "roof.steel3",
  "roof.steel4",
  "roof.steel5",
  "roof.steel6",
  "roof.steel7",
  "roof.steel8",
);
link(18, [5, 6], "barrier.roll");
link(18, [7], "barrier.pvc");
link(18, [12], "flashing.gutter");
link(18, [13], "flashing.down");
link(19, [1, 2, 3, 8], "barrier.roll");
link(20, [1], "insulation.facade", "insulation.wool");
link(20, [2], "insulation.eps", "insulation.xps");
link(20, [3, 4, 5, 6], "insulation.xps");
link(20, [7, 8], "insulation.wool", "insulation.glass");
link(20, [9], "insulation.roof", "insulation.pir");
link(20, [10, 11], "insulation.facade", "insulation.xps");
link(20, [12, 18], "insulation.wool");
link(20, [13], "barrier.vapour");
link(20, [14], "barrier.wind");
link(21, [11], "facade.fiber");
link(21, [12], "facade.acp");
link(21, [14], "facade.siding");
link(21, [15], "facade.sandwich", "facade.pir");
link(22, [8], "door.wood", "door.glass");
link(22, [18], "window.sill");
link(22, [19], "window.drip");
link(22, [21], "door.trim");
link(22, [22], "door.extension");
link(23, [19], "partition.beacon");
link(26, [11], "flooring.base");
link(26, [12], "flooring.lam32", "flooring.lam33");
link(26, [13], "flooring.park");
link(26, [15], "flooring.lino");
link(27, [1, 3, 4], "tile.wall");
link(27, [2, 10], "tile.granite", "tile.polished");
link(27, [5, 12], "tile.mosaic");
link(27, [9], "tile.floor");
link(28, [1, 2], "timber.lining");
link(28, [3], "panels.mdf");
link(28, [6], "flooring.plinth");
link(28, [23], "door.wood", "door.glass");
link(
  29,
  [1, 5, 6],
  "water.p10",
  "water.p20",
  "water.metal",
  "water.pex",
  "water.copper",
);
link(
  29,
  [2, 3],
  "water.glass",
  "water.al",
  "water.metal",
  "water.pex",
  "water.copper",
);
link(29, [7], "pipe-cover.pe", "pipe-cover.rubber");
link(29, [10], "valve.brass", "valve.male", "valve.weld");
link(29, [11], "valve.check");
link(29, [14], "valve.filter");
link(30, [1, 2, 3], "sewer.pp");
link(30, [6], "fittings-drain.access");
link(30, [12], "bath.wall");
link(30, [14], "bath.bidet");
link(30, [15], "bath.sink");
link(30, [17], "bath.tub");
link(30, [18], "bath.tray");
link(30, [20], "bath.tap", "bath.kitchen", "bath.bath");
link(
  31,
  [1, 2, 3, 4],
  "steel-pipe.vgp",
  "water.copper",
  "water.al",
  "water.pex",
);
link(31, [5], "water.pex", "water.metal");
link(31, [6], "pipe-cover.rubber");
link(31, [7], "heating.panel11", "heating.panel22", "heating.panel33");
link(31, [8], "heating.alu", "heating.bi");
link(31, [14], "heating.tank");
link(32, [1], "duct.spiral");
link(32, [2], "duct.rect");
link(32, [3], "duct.flex", "duct.insulated");
link(32, [5], "insulation.tube");
link(32, [7], "air.grille");
link(32, [8], "air.diff");
link(32, [9], "air.damper");
link(33, [1, 2, 3, 4], "power.vvg", "power.flat", "power.ny", "power.av");
link(33, [5], "conduit.tray");
link(33, [6], "conduit.pvc", "conduit.pe");
link(33, [7], "wire.puv", "wire.pugv");
link(33, [9], "cabletray.tray0", "cabletray.tray1", "cabletray.tray2");
link(33, [12], "switchboard.panel", "switchboard.wall");
link(
  33,
  [14],
  "breaker.c1P",
  "breaker.b1P",
  "breaker.c2P",
  "breaker.b2P",
  "breaker.c3P",
  "breaker.b3P",
  "breaker.c4P",
  "breaker.b4P",
);
link(33, [15], "breaker.rcd2", "breaker.rcd4");
link(33, [18], "switchboard.outlet");
link(33, [19], "switchboard.socket");
link(34, [6], "light.office");
link(34, [10], "light.flood");
link(34, [13], "light.road");
link(34, [14], "switchboard.light", "switchboard.double");
link(35, [1], "data.utp", "data.foil");
link(35, [2], "data.opt");
link(35, [3], "data.coax");
link(35, [4], "data.alarm");
link(36, [1], "pressure.sdr11", "pressure.sdr17");
link(36, [2], "steel-pipe.seam");
link(36, [3, 5], "sewer.pvc", "sewer.sn8", "sewer.double");
link(37, [1, 2, 3], "power.armor");
link(37, [4], "conduit.pe");
link(38, [11], "landscape.tile");
link(40, [21], "landscape.rubber");
link(41, [20], "precast.lintel");

// For variable thicknesses, mixes and assemblies, select the component
// only. No implicit package conversions, compaction or waste coefficients.
type Basis = "DRAWING" | "SHEET" | "MASONRY";
const variable = new Map<string, { rule: Basis; families: Set<string> }>();
function suggest(
  rule: Basis,
  section: number,
  rows: number[],
  ...families: string[]
) {
  for (const row of rows) {
    const code = `BC-W${String(section).padStart(2, "0")}-${String(row).padStart(3, "0")}`;
    if (variable.has(code)) throw new Error("Duplicate component list");
    variable.set(code, { rule, families: new Set(families) });
  }
}
suggest(
  "DRAWING",
  6,
  [2, 6],
  "aggregates.river",
  "aggregates.washed",
  "aggregates.quarry",
);
suggest("DRAWING", 6, [4, 9], "aggregates.gravel");
suggest("DRAWING", 6, [7], "aggregates.granite", "aggregates.limestone");
suggest("DRAWING", 6, [8], "aggregates.pgs");
suggest("DRAWING", 6, [10], "aggregates.clay");
suggest("DRAWING", 7, [18], "aggregates.granite", "aggregates.limestone");
suggest(
  "DRAWING",
  11,
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16],
  "reinforcement.a500",
  "reinforcement.a400",
  "reinforcement.smooth",
  "reinforcement.wire",
);
suggest("DRAWING", 11, [18], "metal-mesh.weld");
suggest(
  "MASONRY",
  14,
  [1, 10, 11, 12, 13, 14, 20],
  "masonry.brick",
  "concrete.mortar",
);
suggest("MASONRY", 14, [2], "masonry.hollow", "concrete.mortar");
suggest("MASONRY", 14, [3], "masonry.lime", "concrete.mortar");
suggest("MASONRY", 14, [4, 15], "masonry.aerated", "mix.block", "mix.winter");
suggest("MASONRY", 14, [5], "masonry.foam", "concrete.mortar");
suggest("MASONRY", 14, [7], "masonry.slag", "concrete.mortar");
suggest("MASONRY", 14, [6, 8, 9, 18, 19], "concrete.mortar");
suggest("MASONRY", 14, [16], "masonry.partition");
suggest("DRAWING", 14, [21], "metal-mesh.weld");
suggest("DRAWING", 15, [17], "electrode.mr", "electrode.u", "electrode.wire");
suggest("DRAWING", 16, [1, 2, 3, 4, 5, 6, 7, 8], "timber.beam", "timber.board");
suggest("DRAWING", 16, [10, 13], "timber.board");
suggest("DRAWING", 16, [17], "panels.osb");
suggest("SHEET", 16, [18], "coating.wood");
suggest("DRAWING", 17, [11], "panels.osb", "panels.fsf");
suggest("DRAWING", 17, [18], "roof.slate");
suggest("SHEET", 18, [4], "barrier.primer");
suggest("SHEET", 18, [8], "barrier.paste");
suggest("SHEET", 19, [10], "barrier.paste");
suggest("SHEET", 19, [16, 17], "sealing.pu");
suggest("SHEET", 20, [1], "mix.insul", "anchors.insulation");
suggest("SHEET", 20, [2], "mix.eps", "anchors.insulation");
suggest("SHEET", 21, [3], "coating.deep");
suggest("SHEET", 21, [5], "plaster.bark", "plaster.pebble");
suggest("SHEET", 21, [6], "paint.acrylic", "paint.silicon");
suggest("SHEET", 22, [20], "sealing.foam", "sealing.winter");
suggest("SHEET", 23, [4, 5], "coating.deep");
suggest(
  "SHEET",
  23,
  [8, 12, 13, 21, 22],
  "plaster.gypsum",
  "plaster.cement",
  "plaster.lime",
);
suggest("SHEET", 23, [9], "plaster.cement", "concrete.plaster");
suggest("SHEET", 23, [11], "plaster.gypsum");
suggest("SHEET", 23, [14], "plaster.start");
suggest("SHEET", 23, [16], "plaster.start", "plaster.finish");
suggest("SHEET", 24, [1, 3, 4, 12, 20], "paint.latex", "paint.white");
suggest("SHEET", 24, [2, 7, 8, 9, 10], "paint.enamel");
suggest("SHEET", 24, [16, 17, 18], "mix.wall");
suggest("SHEET", 24, [21], "plaster.bark", "plaster.pebble");
suggest("DRAWING", 25, [1, 2], "partition.stud", "partition.track");
suggest("DRAWING", 25, [3], "partition.border", "partition.ceiling");
suggest(
  "DRAWING",
  25,
  [4, 6, 13, 14, 16, 21],
  "drywall.gkl",
  "drywall.water",
  "drywall.fire",
);
suggest("DRAWING", 25, [5], "drywall.fibre");
suggest("DRAWING", 25, [15], "drywall.water");
suggest("SHEET", 25, [17], "plaster.joint", "tape.mesh");
suggest("SHEET", 26, [1, 2, 4], "mix.screed");
suggest("SHEET", 26, [5], "mix.self");
suggest("SHEET", 26, [6], "coating.epoxy");
suggest("DRAWING", 26, [10], "panels.fk", "panels.fsf");
suggest("SHEET", 26, [21], "coating.lac");
suggest("SHEET", 27, [1, 2, 3, 4, 5, 8, 9, 10, 12, 13, 15], "mix.tile");
suggest("SHEET", 27, [18], "sealing.white", "sealing.clear");
suggest("DRAWING", 38, [8], "concrete.ready");
suggest("DRAWING", 38, [18, 19], "landscape.curb");
suggest("DRAWING", 39, [10], "aggregates.soil");
suggest("DRAWING", 40, [2], "metal-mesh.chain");
suggest("SHEET", 41, [6, 10], "mix.repair");
suggest("SHEET", 41, [13, 14], "plaster.cement", "plaster.lime");

const geometry = {
  m: "LENGTH",
  m2: "AREA",
  m3: "VOLUME",
  pc: "PIECE",
} as const;
// Product conditions and the manufacturer's reference accompany each suggestion.
// A generic company item is never assumed to be a specific product.
const sheets = [
  {
    code: "BC-W23-006",
    material: "coating.contact",
    rate: "0.35",
    rule: "BETOKONTAKT",
  },
  {
    code: "BC-W23-010",
    material: "plaster.gypsum",
    rate: "8.5",
    rule: "ROTBAND",
  },
  {
    code: "BC-W23-015",
    material: "plaster.finish",
    rate: "0.48",
    rule: "PASTA",
  },
] as const;
type WorkCard = {
  code: string | null;
  work: string;
  workKy: string | null;
  workUnit: string;
};
function original(work: WorkCard) {
  const ref = work.code ? works.get(work.code) : undefined;
  if (
    !ref ||
    normalizeLabel(ref.label) !== normalizeLabel(work.work) ||
    (work.workKy !== null &&
      normalizeLabel(ref.labelKy) !== normalizeLabel(work.workKy)) ||
    symbolKey(units[ref.unit].symbol) !== symbolKey(work.workUnit)
  )
    return;
  return ref;
}

export function materialSelection(work: WorkCard) {
  const ref = original(work);
  if (!ref) return "UNLISTED";
  return workSelections.get(ref.code)?.kind ?? "MATERIALS";
}

// Match only catalog families. Unknown names or incompatible units must never
// acquire the policy of a published work merely by reusing its code.
const componentsByFamily = new Map<string, string[]>();
for (const [code, item] of materials) {
  if (item.usageType !== "CONSUMABLE" || item.trackingMode !== "QUANTITY")
    continue;
  const family = code.split(".").slice(0, 2).join(".");
  const list = componentsByFamily.get(family) ?? [];
  list.push(code);
  componentsByFamily.set(family, list);
}

export function recommendations(work: WorkCard) {
  const ref = original(work);
  const result = new Map<
    string,
    {
      rate: string | null;
      rule:
        | Basis
        | (typeof geometry)[keyof typeof geometry]
        | (typeof sheets)[number]["rule"];
    }
  >();
  if (!ref) return result;
  const selection = workSelections.get(ref.code);
  if (selection) {
    if (selection.kind === "MATERIALS") {
      for (const family of selection.families)
        for (const code of componentsByFamily.get(family) ?? [])
          result.set(code, { rate: null, rule: selection.rule });
    }
    return result;
  }
  const sheet = sheets.find((f) => f.code === ref.code);
  if (
    sheet &&
    ref.unit === "m2" &&
    materials.get(sheet.material)?.unit.symbol === "кг"
  ) {
    result.set(sheet.material, { rule: sheet.rule, rate: sheet.rate });
  }
  const components = variable.get(ref.code);
  if (components) {
    for (const [code, mat] of materials)
      if (
        mat.usageType === "CONSUMABLE" &&
        components.families.has(code.split(".").slice(0, 2).join("."))
      ) {
        result.set(code, { rate: null, rule: components.rule });
      }
  }
  const families = links.get(ref.code);
  if (
    !families ||
    !(
      ref.unit === "pc" ||
      ref.unit === "m" ||
      ref.unit === "m2" ||
      ref.unit === "m3"
    )
  )
    return result;
  for (const [code, mat] of materials) {
    if (
      mat.usageType === "CONSUMABLE" &&
      mat.unit.symbol === units[ref.unit].symbol &&
      families.has(code.split(".").slice(0, 2).join("."))
    ) {
      result.set(code, { rate: "1", rule: geometry[ref.unit] });
    }
  }
  return result;
}
export function libraryMaterial(item: {
  code: string | null;
  name: string;
  symbol: string;
}) {
  const ref = item.code ? materials.get(item.code) : undefined;
  return ref &&
    ref.usageType === "CONSUMABLE" &&
    symbolKey(item.symbol) === symbolKey(ref.unit.symbol) &&
    [ref.names.ru, ref.names.ky].some(
      (s) => normalizeLabel(s) === normalizeLabel(item.name),
    )
    ? ref
    : undefined;
}

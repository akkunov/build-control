// Section and row numbers encode the stable published BC-Wxx-yyy identifiers.
// No entry in this table can provide a numeric rate or a stock movement.
type Selection =
  | { kind: "NO_CONSUMABLES" }
  | { kind: "MATERIALS"; rule: "DRAWING" | "SHEET"; families: string[] };
const coverage = new Map<string, Selection>();
function register(section: number, rows: number[], selection: Selection) {
  for (const row of rows) {
    const code =
      "BC-W" +
      String(section).padStart(2, "0") +
      "-" +
      String(row).padStart(3, "0");
    if (coverage.has(code)) throw new Error("Duplicate work selection " + code);
    coverage.set(code, selection);
  }
}
function materials(
  section: number,
  rows: number[],
  families: string[],
  rule: "DRAWING" | "SHEET" = "DRAWING",
) {
  register(section, rows, { kind: "MATERIALS", rule, families });
}
function withoutConsumables(section: number, rows: number[]) {
  register(section, rows, { kind: "NO_CONSUMABLES" });
}
export const workSelections: ReadonlyMap<string, Selection> = coverage;

// Site preparation
materials(1, [1], ["protection.bags"]);
withoutConsumables(1, [2, 3, 4, 5, 6]);
materials(1, [7], ["aggregates.soil"]);
materials(1, [8], ["siteworks.notice"]);
withoutConsumables(1, [9, 10, 11]);
materials(1, [12], ["siteworks.hose"]);
materials(1, [13], ["metal-mesh.chain", "hollow.square"]);
materials(1, [14], ["pressure.sdr11", "pressure.sdr17", "fittings-pe.sleeve"]);
materials(1, [15], ["light.road", "power.vvg"]);
materials(1, [16], ["timber.board", "hollow.rect"]);
materials(1, [17], ["siteworks.signal"]);
materials(1, [18], ["aggregates.granite", "aggregates.limestone"]);
materials(1, [19, 21], ["aggregates.granite", "siteworks.slab"]);
materials(1, [20], ["timber.board"]);
materials(1, [22], ["siteworks.slab"]);

// Surveying
withoutConsumables(2, [1, 3, 21, 22]);
materials(
  2,
  [2, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  ["siteworks.stake", "siteworks.spray"],
);
materials(2, [4, 5], ["siteworks.pin"]);
materials(2, [6, 7], ["siteworks.mark"]);
materials(2, [8, 20], ["siteworks.spray"]);

// Structural demolition
withoutConsumables(
  3,
  [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
    22, 23,
  ],
);

// Finish and utility removal
withoutConsumables(
  4,
  [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
    22, 23, 24,
  ],
);

// Excavation
withoutConsumables(
  5,
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 22],
);
materials(5, [20], ["timber.board", "timber.beam"]);
materials(5, [21], ["timber.beam"]);

// Fill and bases
materials(6, [1, 5, 12], ["siteworks.fill"]);
withoutConsumables(6, [3, 14, 15, 16, 17, 18, 19, 20]);
materials(6, [11], ["siteworks.clay"]);
materials(6, [13], ["siteworks.dust"]);
materials(6, [22], ["roads.grid"]);
materials(6, [23], ["siteworks.mat"]);

// Drainage
withoutConsumables(7, [1, 2, 3, 19, 20]);
materials(7, [4, 5], ["sewer.drain", "roads.geo"]);
materials(7, [6], ["siteworks.channel"]);
materials(7, [7], ["siteworks.concrete"]);
materials(7, [9], ["siteworks.bare"]);
materials(7, [10], ["siteworks.drain"]);
materials(7, [11], ["siteworks.grate"]);
materials(7, [12], ["sewer.well"]);
materials(7, [13], ["siteworks.inlet"]);
materials(7, [14], ["siteworks.trap"]);
materials(7, [15], ["siteworks.hose"]);
withoutConsumables(7, [16]);
materials(7, [17], ["sewer.pvc", "fittings-drain.seal"]);
materials(7, [22], ["siteworks.filter"]);

// Piles and ground support
withoutConsumables(8, [1, 2, 3, 4, 11, 12, 14, 17, 19, 20, 21]);
materials(8, [5], ["concrete.ready", "concrete-parts.cage"]);
materials(8, [6, 7, 9], ["cement.pc", "cement.cem"]);
materials(8, [8], ["concrete-parts.tie"]);
materials(8, [10, 13], ["concrete-parts.sheet"]);
materials(8, [15], ["concrete-parts.pile"]);
materials(8, [16], ["concrete-parts.screw"]);
materials(8, [18], ["concrete-parts.head"]);

// Foundations
materials(9, [6], ["aggregates.stone", "concrete.ready"]);
materials(9, [15], ["concrete-parts.pad"]);
materials(9, [16], ["precast.foundation"]);
materials(9, [17], ["concrete-parts.grade"]);
materials(9, [18], ["concrete-parts.socket"]);
materials(9, [19], ["concrete-parts.frame"]);
materials(9, [20], ["sealing.pu"], "SHEET");
materials(9, [21], ["waterproof.stop"]);
materials(9, [22], ["concrete-parts.grout"]);

// Formwork
materials(
  10,
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  ["panels.film", "timber.board", "nails.nail"],
);
withoutConsumables(10, [15, 16, 17, 18, 19, 20, 21]);
materials(10, [22], ["timber.board", "panels.fsf"]);

// Reinforcement
materials(11, [13], ["abrasives.metal"]);
withoutConsumables(11, [14]);
materials(11, [17], ["concrete-parts.cage", "nails.wire"]);
materials(11, [19], ["concrete-parts.insert"]);
materials(11, [20], ["concrete-parts.coupler"]);
materials(11, [21], ["electrode.u", "electrode.wire"]);
materials(11, [22], ["concrete-parts.bolt"]);
materials(11, [23], ["concrete-parts.spacer"]);

// Concrete
materials(12, [20], ["barrier.film"]);
withoutConsumables(12, [21, 22]);
materials(12, [23], ["concrete-parts.joint", "sealing.pu"]);

// Precast
materials(13, [1], ["concrete-parts.column"]);
materials(13, [2], ["concrete-parts.girder"]);
materials(13, [3], ["concrete-parts.runway"]);
materials(13, [5], ["concrete-parts.rib"]);
materials(13, [6], ["concrete-parts.solid"]);
materials(13, [7], ["concrete-parts.balcony"]);
materials(13, [8], ["concrete-parts.loggia"]);
materials(13, [9], ["concrete-parts.stairs"]);
materials(13, [10], ["concrete-parts.landing"]);
materials(13, [11], ["concrete-parts.outer"]);
materials(13, [12], ["concrete-parts.inner"]);
materials(13, [13], ["concrete-parts.vent"]);
materials(13, [14], ["concrete-parts.lift"]);
materials(13, [15], ["concrete-parts.parapet"]);
materials(13, [17], ["concrete-parts.canopy"]);
materials(13, [18], ["concrete-parts.truss"]);
materials(13, [19], ["concrete-parts.grout"]);
materials(13, [20], ["sealing.pu"], "SHEET");

// Masonry
materials(14, [17], ["concrete-parts.glass"]);
materials(14, [22], ["concrete-parts.link"]);
materials(14, [23], ["masonry.brick", "masonry.fire"]);

// Steel structures
materials(15, [1], ["structural.beam", "hollow.square"]);
materials(15, [2, 7], ["structural.beam"]);
materials(
  15,
  [3, 4, 5, 6, 10, 11, 13],
  ["hollow.rect", "angle.equal", "structural.channel"],
);
materials(15, [8, 9, 12], ["structural.channel", "angle.equal"]);
materials(15, [14], ["roof-parts.grate"]);
materials(15, [15, 16], ["rolled-sheet.hot", "angle.equal", "electrode.wire"]);
materials(15, [18, 19], ["hollow.square", "steel-pipe.inox"]);
materials(15, [20], ["roof-parts.bolt"]);
materials(15, [21], ["roof-parts.bracket"]);
materials(15, [22], ["rolled-sheet.hot", "concrete-parts.bolt"]);
materials(
  15,
  [23],
  ["roof.steel6", "roof.steel7", "roof.steel8", "screws.roof"],
);

// Timber frames
materials(16, [9], ["roof-parts.glulam"]);
materials(16, [11, 14, 15], ["timber.beam", "timber.board", "nails.nail"]);
materials(16, [12], ["roof-parts.beam"]);
materials(16, [16], ["screws.lag", "nails.nail"]);
materials(16, [19], ["waterproof.wood"], "SHEET");
materials(16, [20], ["abrasives.circle", "abrasives.paper"]);
materials(16, [21], ["roof-parts.jute"]);

// Pitched roofs
materials(17, [1, 2], ["timber.beam", "timber.board"]);
materials(17, [3], ["timber.rail"]);
materials(17, [8], ["roof-parts.snow"]);
materials(17, [9], ["roof-parts.guard"]);
materials(17, [10], ["timber.board", "timber.rail"]);
materials(17, [12], ["roof-parts.underlay"]);
materials(17, [13], ["roof-parts.seam"]);
materials(17, [16], ["roof-parts.tile"]);
materials(17, [19], ["roof-parts.breath"]);
materials(17, [20], ["roof-parts.soffit"]);
materials(17, [21], ["roof-parts.flashing"]);
materials(17, [22], ["roof-parts.vent"]);

// Flat roofs and gutters
withoutConsumables(18, [1, 22]);
materials(18, [2], ["aggregates.clay"]);
materials(18, [3], ["roof-parts.wedge"]);
materials(18, [9], ["aggregates.gravel"]);
materials(18, [10], ["roof-parts.pad"]);
materials(18, [11], ["roof-parts.cap"]);
materials(18, [14], ["roof-parts.pipe"]);
materials(18, [15], ["flashing.drip"]);
materials(18, [16], ["roof-parts.inlet"]);
materials(18, [17], ["roof-parts.scupper"]);
materials(18, [18], ["roof-parts.leaves"]);
materials(18, [19], ["roof-parts.hatch"]);
materials(18, [20], ["roof-parts.elbow"]);
materials(18, [21], ["sealing.pu", "roof-parts.flashing"], "SHEET");

// Waterproofing
materials(19, [4, 5, 6, 7], ["waterproof.coat"], "SHEET");
materials(19, [9], ["waterproof.deep"], "SHEET");
materials(19, [11], ["waterproof.mat"]);
materials(19, [12], ["waterproof.stud"]);
materials(19, [13], ["waterproof.tape"]);
materials(19, [14], ["waterproof.stop"]);
materials(19, [15], ["waterproof.cord"]);
materials(19, [18], ["mix.repair"], "SHEET");
materials(19, [19], ["waterproof.inject"], "SHEET");
materials(19, [20], ["waterproof.sleeve"]);
materials(19, [21], ["waterproof.cuff"]);

// Insulation
materials(20, [15], ["cladding.foam"], "SHEET");
materials(20, [16], ["aggregates.clay"]);
materials(20, [17], ["cladding.sound"]);
materials(20, [19], ["cladding.panel"]);
materials(20, [20], ["cladding.vibration"]);
materials(20, [21], ["cladding.tape"]);
materials(20, [22], ["tape.damp"]);

// Facades
materials(21, [1], ["abrasives.circle"]);
withoutConsumables(21, [2]);
materials(21, [4], ["cladding.mesh"]);
materials(21, [7], ["cladding.stone"]);
materials(21, [8], ["cladding.rail", "cladding.bracket"]);
materials(21, [9], ["cladding.cassette"]);
materials(21, [10], ["cladding.granite"]);
materials(21, [13], ["cladding.vinyl"]);
materials(21, [16], ["cladding.plank"]);
materials(21, [17], ["cladding.start"]);
materials(21, [18], ["cladding.ledge"]);
materials(21, [19], ["cladding.angle"]);
materials(21, [20], ["cladding.fire"]);
materials(21, [21], ["cladding.bracket", "anchors.wedge"]);
materials(21, [22], ["cladding.decor"]);

// Windows and doors
materials(22, [1], ["openings.pvc"]);
materials(22, [2], ["openings.alu"]);
materials(22, [3], ["openings.wood"]);
materials(22, [4], ["openings.roof"]);
materials(22, [5], ["openings.balcony"]);
materials(22, [6], ["window.pane"]);
materials(22, [7], ["door.steel"]);
materials(22, [9], ["openings.fire"]);
materials(22, [10], ["openings.slide"]);
materials(22, [11], ["openings.glass"]);
materials(22, [12], ["openings.gate"]);
materials(22, [13], ["openings.blind"]);
materials(22, [14], ["window.mosquito"]);
materials(22, [15], ["window.pane", "openings.alu"]);
materials(22, [16], ["openings.mullion", "window.pane"]);
materials(22, [17], ["glass.safe"]);
withoutConsumables(22, [23]);

// Surface preparation
withoutConsumables(23, [1, 2, 3]);
materials(23, [7], ["metal-mesh.weld"]);
materials(23, [17, 18], ["abrasives.paper", "abrasives.circle"]);
materials(23, [20], ["linings.corner"]);
materials(23, [23], ["concrete.plaster"]);

// Paint and wallpaper
materials(24, [5], ["coating.epoxy"], "SHEET");
materials(24, [6], ["linings.floor"], "SHEET");
materials(24, [11, 13], ["linings.heat"], "SHEET");
materials(24, [14], ["paint.white"], "SHEET");
materials(24, [15], ["linings.border"]);
materials(24, [19], ["linings.cloth"]);
materials(24, [22], ["linings.lac"], "SHEET");
materials(24, [23], ["linings.stain"], "SHEET");

// Ceilings and linings
materials(25, [7], ["linings.module"]);
materials(25, [8], ["linings.strip"]);
materials(25, [9], ["linings.cassette"]);
materials(25, [10], ["linings.stretch"]);
materials(25, [11], ["linings.acoustic"]);
materials(25, [12], ["linings.pvc"]);
materials(25, [18], ["drywall.water", "partition.stud", "partition.track"]);
materials(25, [19], ["drywall.gkl", "partition.ceiling"]);
materials(25, [20], ["linings.shadow"]);
materials(25, [22], ["linings.hatch"]);
materials(25, [23], ["linings.frame"]);

// Floors
materials(26, [3], ["drywall.fibre", "aggregates.clay"]);
materials(26, [7], ["stonework.pu"], "SHEET");
materials(26, [8], ["stonework.hard"], "SHEET");
materials(26, [9], ["stonework.raised", "stonework.support"]);
materials(26, [14], ["stonework.park"]);
materials(26, [16], ["stonework.carpet"]);
materials(26, [17], ["stonework.vinyl", "stonework.glue"]);
materials(26, [18], ["stonework.deck"]);
materials(26, [19], ["stonework.cup"]);
materials(26, [20], ["abrasives.paper"]);
materials(26, [22], ["stonework.weld"]);
materials(26, [23], ["abrasives.diamond"]);
materials(26, [24], ["stonework.edge"]);

// Tile and stone
materials(27, [6], ["stonework.marble"]);
materials(27, [7, 14], ["stonework.stone"]);
materials(27, [11], ["stonework.granite"]);
materials(27, [16], ["stonework.trim"]);
materials(27, [17], ["stonework.disk"]);
materials(27, [19], ["stonework.grout"], "SHEET");
materials(27, [20], ["stonework.epoxy"], "SHEET");
materials(27, [21], ["stonework.polish"]);
materials(27, [22], ["stonework.protect"], "SHEET");
materials(27, [23], ["drill-bits.core"]);

// Joinery
materials(28, [4], ["linings.veneer"]);
materials(28, [5], ["linings.plinth"]);
materials(28, [7], ["linings.mould"]);
materials(28, [8], ["linings.rail"]);
materials(28, [9], ["timber.rail"]);
materials(28, [10], ["panels.mdf", "panels.lam"]);
materials(28, [11], ["linings.top"]);
materials(28, [12], ["linings.step"]);
materials(28, [13], ["linings.post"]);
materials(28, [14], ["door.frame"]);
materials(28, [15], ["openings.handle"]);
materials(28, [16], ["openings.surface"]);
materials(28, [17], ["openings.closer"]);
materials(28, [18], ["openings.stop"]);
materials(28, [19], ["openings.eye"]);
materials(28, [20], ["openings.limit"]);
materials(28, [21], ["openings.lock"]);
materials(28, [22], ["openings.hinge"]);

// Water supply
materials(29, [4], ["steel-pipe.vgp", "steel-pipe.seam"]);
materials(29, [8], ["abrasives.diamond"]);
materials(29, [9], ["plumbing-parts.manifold"]);
materials(29, [12], ["plumbing-parts.reducer"]);
materials(29, [13], ["plumbing-parts.meter"]);
materials(29, [15], ["plumbing-parts.fine"]);
materials(29, [16], ["plumbing-parts.wall"]);
materials(29, [17], ["plumbing-parts.hammer"]);
materials(29, [18], ["plumbing-parts.tank"]);
materials(29, [19], ["plumbing-parts.flow"]);
materials(29, [20], ["plumbing-parts.fire"]);
materials(29, [21], ["fittings-pp.tee", "threaded.tee"]);
materials(29, [22], ["plumbing-parts.sleeve"]);

// Plumbing
materials(30, [4], ["plumbing-parts.pipe"]);
materials(30, [5], ["plumbing-parts.noise"]);
materials(30, [7], ["plumbing-parts.valve"]);
materials(30, [8], ["plumbing-parts.trap"]);
materials(30, [9], ["plumbing-parts.channel"]);
materials(30, [10], ["bath.toilet"]);
materials(30, [11], ["bath.frame"]);
materials(30, [13], ["plumbing-parts.urinal"]);
materials(30, [16], ["plumbing-parts.sink"]);
materials(30, [19], ["plumbing-parts.shower"]);
materials(30, [21], ["plumbing-parts.siphon"]);
materials(30, [22], ["plumbing-parts.towel"]);
materials(30, [23], ["plumbing-parts.spray"]);

// Heating
materials(31, [9], ["climate.floor"]);
materials(31, [10], ["climate.regulator"]);
materials(31, [11], ["climate.balance"]);
materials(31, [12], ["climate.air"]);
materials(31, [13], ["climate.pump"]);
materials(31, [15], ["heating.manifold"]);
materials(31, [16], ["climate.mixer"]);
materials(31, [17], ["climate.meter"]);
materials(31, [18], ["climate.exchange"]);
materials(31, [19], ["climate.wall"]);
materials(31, [20], ["climate.boiler"]);
materials(31, [21], ["climate.safety"]);
materials(31, [22], ["climate.thermostat"]);
materials(31, [23], ["insulation.foil"]);

// Heating, ventilation and cooling
materials(32, [4], ["climate.smoke"]);
materials(32, [6], ["climate.wrap"], "SHEET");
materials(32, [10], ["climate.valve"]);
materials(32, [11], ["climate.silencer"]);
materials(32, [12], ["climate.extract"]);
materials(32, [13], ["climate.roof"]);
materials(32, [14], ["climate.hood"]);
materials(32, [15], ["climate.unit"]);
materials(32, [16], ["climate.recovery"]);
materials(32, [17], ["climate.curtain"]);
materials(32, [18], ["climate.inside"]);
materials(32, [19], ["climate.outside"]);
materials(32, [20], ["climate.coil"]);
materials(32, [21], ["climate.copper"]);
materials(32, [22], ["climate.drain"]);

// Power
materials(33, [8], ["steel-bar.zinc-strip", "steel-bar.strip"]);
materials(33, [10], ["electrics.bus"]);
materials(33, [11], ["abrasives.diamond"]);
materials(33, [13], ["electrics.input"]);
materials(33, [16], ["electrics.meter"]);
materials(33, [17], ["electrics.power"]);
materials(33, [20], ["electrics.junction"]);
materials(33, [21], ["electrics.ground"]);
materials(33, [22], ["electrics.surge"]);
materials(33, [23, 24], ["electric-access.lug", "electric-access.sleeve"]);

// Lighting
materials(34, [1], ["electrics.recess"]);
materials(34, [2], ["electrics.surface"]);
materials(34, [3], ["electrics.pendant"]);
materials(34, [4], ["electrics.wall"]);
materials(34, [5], ["electrics.chandelier"]);
materials(34, [7], ["electrics.track"]);
materials(34, [8], ["electrics.emergency"]);
materials(34, [9], ["electrics.exit"]);
materials(34, [11], ["electrics.garden"]);
materials(34, [12], ["electrics.pole"]);
materials(34, [15], ["electrics.switch"]);
materials(34, [16], ["electrics.dimmer"]);
materials(34, [17], ["electrics.motion"]);
materials(34, [18], ["electrics.relay"]);
materials(34, [19], ["electrics.supply"]);
materials(34, [20], ["electrics.strip"]);
materials(34, [21], ["electrics.profile"]);
materials(34, [22], ["electrics.rail"]);

// Communications and alarms
materials(35, [5], ["signals.cable"]);
materials(35, [6], ["signals.rack"]);
materials(35, [7], ["signals.patch"]);
materials(35, [8], ["signals.socket"]);
materials(35, [9], ["signals.wifi"]);
materials(35, [10], ["signals.inside"]);
materials(35, [11], ["signals.outside"]);
materials(35, [12], ["signals.recorder"]);
materials(35, [13], ["signals.panel"]);
materials(35, [14], ["signals.handset"]);
materials(35, [15], ["signals.reader"]);
materials(35, [16], ["signals.lock"]);
materials(35, [17], ["signals.smoke"]);
materials(35, [18], ["signals.heat"]);
materials(35, [19], ["signals.manual"]);
materials(35, [20], ["signals.alarm"]);
materials(35, [21], ["signals.controller"]);
materials(35, [22], ["signals.sensor"]);
materials(35, [23], ["signals.sleeve"]);
materials(35, [24], ["signals.plug"]);

// Outdoor pipework
materials(36, [4], ["plumbing-parts.pipe"]);
materials(36, [6], ["networks.heat"]);
materials(36, [7], ["networks.pipe"]);
materials(36, [8], ["steel-pipe.seam"]);
materials(36, [9, 10, 11], ["precast.ring", "precast.bottom"]);
materials(36, [12], ["networks.chamber"]);
materials(36, [13], ["networks.hatch"]);
materials(36, [14], ["networks.hydrant"]);
materials(36, [15], ["valve.gate"]);
materials(36, [16], ["networks.fixed"]);
materials(36, [17], ["networks.sliding"]);
materials(36, [18], ["networks.joint"]);
withoutConsumables(36, [19]);
materials(36, [20], ["fittings-pe.fusion"]);
materials(36, [21], ["fittings-drain.seal"]);
materials(36, [22], ["networks.seal"]);

// Power networks
materials(37, [5], ["networks.tape"]);
materials(37, [6], ["networks.slab"]);
materials(37, [7], ["networks.well"]);
materials(37, [8], ["networks.concrete"]);
materials(37, [9], ["networks.steel"]);
materials(37, [10], ["networks.cross"]);
materials(37, [11], ["networks.insulator"]);
materials(37, [12], ["networks.clamp"]);
materials(37, [13], ["networks.splice"]);
materials(37, [14], ["networks.end"]);
materials(37, [15], ["networks.cabinet"]);
materials(37, [16], ["networks.transformer"]);
materials(37, [17], ["networks.station"]);
materials(37, [18], ["networks.mast"]);
materials(37, [19], ["wire.sip"]);
materials(37, [20], ["networks.wire"]);
materials(37, [21], ["conduit.pe", "steel-pipe.seam"]);

// Roads and paving
withoutConsumables(38, [1, 9]);
materials(
  38,
  [2],
  ["aggregates.river", "aggregates.washed", "aggregates.quarry"],
);
materials(38, [3, 17], ["aggregates.granite", "aggregates.limestone"]);
materials(38, [4], ["grounds.grid"]);
materials(38, [5], ["grounds.emulsion"], "SHEET");
materials(38, [6], ["roads.coarse"]);
materials(38, [7], ["roads.hot", "roads.asphalt"]);
materials(38, [10], ["roads.cold", "roads.hot"]);
materials(38, [12], ["grounds.stone"]);
materials(38, [13], ["landscape.tactile"]);
materials(38, [14], ["grounds.lawn"]);
materials(38, [15], ["aggregates.gravel"]);
materials(38, [16], ["concrete.ready"]);
materials(38, [20], ["grounds.mark"], "SHEET");
materials(38, [21], ["grounds.rail"]);
materials(38, [22], ["grounds.sign"]);
materials(38, [23], ["grounds.bump"]);

// Landscaping
withoutConsumables(39, [1, 9, 11, 16]);
materials(39, [2], ["aggregates.soil"]);
materials(39, [3], ["grounds.seed"], "SHEET");
materials(39, [4], ["grounds.roll"]);
materials(39, [5], ["grounds.flowers", "aggregates.soil"]);
materials(39, [6], ["grounds.cover"]);
materials(39, [7], ["grounds.bark"]);
materials(39, [8], ["grounds.pebbles"]);
materials(39, [12], ["grounds.tree"]);
materials(39, [13], ["grounds.pine"]);
materials(39, [14, 20], ["grounds.bush"]);
materials(39, [15], ["grounds.stake"]);
materials(39, [17], ["grounds.sprinkler"]);
materials(39, [18], ["grounds.valve"]);
materials(39, [19], ["grounds.controller"]);
materials(39, [21], ["grounds.drip"]);
materials(39, [22], ["pressure.sdr11", "pressure.sdr17"]);

// Fencing and outdoor installations
materials(40, [1], ["roof.steel0", "roof.steel1", "roof.steel2"]);
materials(40, [3], ["outdoors.panel"]);
materials(40, [4], ["timber.board", "nails.nail"]);
materials(40, [5], ["outdoors.net"]);
materials(40, [6], ["outdoors.rail"]);
materials(40, [7], ["outdoors.post"]);
materials(40, [8], ["outdoors.wicket"]);
materials(40, [9], ["outdoors.swing"]);
materials(40, [10], ["outdoors.slide"]);
materials(40, [11], ["outdoors.drive"]);
materials(40, [12], ["outdoors.barrier"]);
materials(40, [13], ["outdoors.bollard"]);
materials(40, [14], ["outdoors.bench"]);
materials(40, [15], ["outdoors.bin"]);
materials(40, [16], ["outdoors.rack"]);
materials(40, [17], ["outdoors.swings"]);
materials(40, [18], ["outdoors.sand"]);
materials(40, [19], ["outdoors.fitness"]);
materials(40, [20], ["outdoors.basket"]);
materials(40, [22], ["outdoors.rubber", "outdoors.binder"], "SHEET");
materials(40, [23], ["outdoors.grass"]);

// Repair
materials(41, [1], ["abrasives.diamond"]);
materials(41, [2], ["waterproof.resin"], "SHEET");
materials(41, [3], ["mix.repair"], "SHEET");
materials(41, [4], ["rolled-sheet.hot"]);
materials(41, [5], ["concrete.ready", "reinforcement.a500"]);
materials(41, [7], ["concrete-parts.joint", "sealing.pu"]);
withoutConsumables(41, [8]);
materials(41, [9], ["abrasives.wheel"]);
materials(41, [11], ["waterproof.spray"], "SHEET");
materials(41, [12], ["waterproof.carbon"]);
materials(41, [15], ["barrier.roll"]);
materials(41, [16], ["waterproof.metal"], "SHEET");
materials(41, [17], ["waterproof.paint", "coating.metal"], "SHEET");
materials(41, [18], ["angle.equal", "steel-bar.strip"]);
materials(41, [19], ["structural.channel", "angle.equal"]);
materials(41, [21], ["tile.wall", "tile.floor", "mix.tile"]);
materials(41, [22], ["masonry.brick", "concrete.mortar"]);

// Testing and handover
withoutConsumables(
  42,
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21],
);
materials(42, [22], ["protection.cloth"]);
materials(42, [23], ["protection.bags", "protection.cloth"]);

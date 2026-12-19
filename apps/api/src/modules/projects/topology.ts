import type { Project } from "./project.js";

type Location = Readonly<{
  id: string;
  tenantId: string;
  projectId: string;
  label: string;
}>;
export type Block = Location & { readonly kind: "BLOCK" };
export type Floor = Location & {
  readonly kind: "FLOOR";
  readonly blockId: string;
};
export type Zone = Location & {
  readonly kind: "ZONE";
  readonly floorId: string;
};
type Structure = Readonly<{
  blocks: readonly Block[];
  floors: readonly Floor[];
  zones: readonly Zone[];
}>;

// Validate the proposed snapshot against locked rows. Removal of a referenced
// zone also needs a database FK to serialize concurrent first use.
export function validateTopology(
  project: Pick<Project, "tenantId" | "id">,
  previous: Structure,
  next: Structure,
  usedZoneIds: ReadonlySet<string>,
) {
  const parentById = new Map<string, string>();
  const blocks = new Set<string>();
  const floors = new Set<string>();
  function register(node: Block | Floor | Zone, parent: string) {
    if (node.tenantId !== project.tenantId || node.projectId !== project.id)
      throw new Error("TARGET_UNAVAILABLE");
    if (parentById.has(node.id)) throw new Error("DUPLICATE_NODE");
    if (!node.label.trim()) throw new Error("INVALID_NAME");
    parentById.set(node.id, parent);
  }
  for (const block of next.blocks) {
    register(block, "BLOCK");
    blocks.add(block.id);
  }
  for (const floor of next.floors) {
    if (!blocks.has(floor.blockId)) throw new Error("UNKNOWN_BLOCK");
    register(floor, "FLOOR:" + floor.blockId);
    floors.add(floor.id);
  }
  for (const zone of next.zones) {
    if (!floors.has(zone.floorId)) throw new Error("UNKNOWN_FLOOR");
    register(zone, "ZONE:" + zone.floorId);
  }
  function unchanged(id: string, parent: string) {
    const current = parentById.get(id);
    if (current !== undefined && current !== parent)
      throw new Error("NODE_ID_REUSED");
  }
  for (const block of previous.blocks) unchanged(block.id, "BLOCK");
  for (const floor of previous.floors)
    unchanged(floor.id, "FLOOR:" + floor.blockId);
  for (const zone of previous.zones) {
    unchanged(zone.id, "ZONE:" + zone.floorId);
    if (!parentById.has(zone.id) && usedZoneIds.has(zone.id))
      throw new Error("ZONE_IN_USE");
  }
}

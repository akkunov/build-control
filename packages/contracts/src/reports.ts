import { z } from "zod";
const id = z.uuid(),
  day = z.iso.date().refine((v) => !v.startsWith("0000"));
const report = z.enum(["R01", "R02", "R03", "R04", "R05", "R06"]);
const movement = z.enum([
  "OPENING",
  "RECEIPT",
  "ISSUE",
  "RETURN",
  "TRANSFER",
  "TRANSIT",
  "CONSUMPTION",
  "DISPOSAL",
  "CORRECTION",
  "HOLD",
  "RELEASE",
]);
export const reportsQuery = z.strictObject({
  tenantId: id,
  report,
  locationId: id.optional(),
  warehouseId: id.optional(),
  projectId: id.optional(),
  materialId: id.optional(),
  from: day.optional(),
  through: day.optional(),
  movement: movement.optional(),
  asOf: z.iso
    .datetime()
    .refine((v) => !v.startsWith("0000"))
    .optional(),
  export: z.enum(["PDF", "EXCEL"]).optional(),
});
const option = z.strictObject({ id, name: z.string() });
export const reportsPage = z.strictObject({
  report,
  asOf: z.string(),
  localTime: z.string(),
  director: z.boolean(),
  locations: z.array(
    option.extend({
      warehouseId: id,
      warehouse: z.string(),
      projectId: id.nullable(),
      project: z.string().nullable(),
    }),
  ),
  materials: z.array(option),
  rows: z.array(
    z.strictObject({
      locationId: id,
      materialId: id,
      material: z.string(),
      unit: z.string(),
      asset: z.string().nullable(),
      holder: z.string(),
      measures: z.array(
        z.strictObject({
          key: z.enum([
            "physical",
            "usable",
            "reserved",
            "held",
            "free",
            "quantity",
            "declared",
            "posted",
            "pending",
            "returned",
            "allowance",
            "deviation",
            "expected",
            "actual",
            "rate",
            "revision",
            "loan",
          ]),
          value: z.string().nullable(),
        }),
      ),
      status: z.string(),
      description: z.string().nullable(),
      date: z.string().nullable(),
      documents: z.array(
        z.strictObject({
          id,
          ref: z.string(),
          kind: z.string(),
          at: z.string(),
          quantity: z.string().nullable(),
          note: z.string().nullable(),
        }),
      ),
    }),
  ),
});

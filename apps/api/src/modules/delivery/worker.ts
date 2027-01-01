import type { PrismaClient } from "../../generated/prisma/client.js";
import { deliverNext } from "../../common/outbox.js";
import { digest, render, sheet } from "./render.js";

export async function processExport(
  db: PrismaClient,
  t: string,
  id: string,
  generate = render,
) {
  const [job] = await db.$queryRaw<
    { format: "PDF" | "XLSX"; snapshot: unknown; digest: string }[]
  >`SELECT format,snapshot,digest FROM report_job WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND expires_at>clock_timestamp() AND snapshot IS NOT NULL AND failures<3`;
  if (!job) return;
  try {
    const frozen = sheet.parse(job.snapshot);
    if (digest(frozen) !== job.digest) throw Error("invalid export snapshot");
    const bytes = await generate(job.format, frozen);
    if (!bytes.length) throw Error("empty export");
    if (bytes.length > 16 * 1024 * 1024) {
      // Generating the same frozen sheet again cannot reduce its size.
      await db.$executeRaw`UPDATE report_job SET too_large=true,snapshot=NULL
        WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND snapshot IS NOT NULL AND expires_at>clock_timestamp()`;
      return;
    }
    await db.$executeRaw`UPDATE report_job SET content=${bytes},snapshot=NULL WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND expires_at>clock_timestamp() AND snapshot IS NOT NULL AND failures<3`;
  } catch {
    const [updated] = await db.$queryRaw<
      { failures: number }[]
    >`UPDATE report_job SET failures=failures+1,snapshot=CASE WHEN failures=2 THEN NULL ELSE snapshot END WHERE tenant_id=${t}::uuid AND id=${id}::uuid AND snapshot IS NOT NULL AND failures<3 RETURNING failures`;
    if (updated && updated.failures < 3) throw Error("export retry");
  }
}
export const notificationOps = [
  "supply.CHECK",
  "supply.ASK",
  "supply.ANSWER",
  "custody.PREPARE",
  "stock.INVESTIGATE",
  "stock.CLOSE_CASE",
];
export async function dispatch(
  worker: PrismaClient,
  db: PrismaClient,
  operation: string,
  generate = render,
) {
  if (!notificationOps.includes(operation) && operation !== "delivery.EXPORT")
    throw Error("unsupported operation");
  return deliverNext(worker, operation, async (e) => {
    const t = e.tenantId,
      f = e.factId;
    if (operation === "delivery.EXPORT")
      return processExport(db, t, f, generate);
    // Resolve the immutable domain event, not a client-supplied recipient or message.
    await db.$executeRaw`INSERT INTO notice_signal(tenant_id,case_id,kind,version,event_id)
 SELECT ${t}::uuid,x.id,x.kind,${e.version}::int,${e.eventId}::uuid FROM (
 SELECT request_id id,'DEMAND' kind FROM supply_event WHERE ${operation} IN ('supply.CHECK','supply.ASK','supply.ANSWER') AND tenant_id=${t}::uuid AND id=${f}::uuid AND state='REVIEW'
 UNION ALL SELECT id,'TRANSFER' FROM custody_move WHERE ${operation}='custody.PREPARE' AND tenant_id=${t}::uuid AND id=${f}::uuid AND approval='DIR'
 UNION ALL SELECT case_id,CASE WHEN action='CLOSE_CASE' THEN 'RESOLVED' ELSE 'CASE' END FROM stock_case_event WHERE ${operation} IN ('stock.INVESTIGATE','stock.CLOSE_CASE') AND tenant_id=${t}::uuid AND id=${f}::uuid AND (action='CLOSE_CASE' OR resolution IN ('WRITE_OFF','ADJUST','REVERSE'))
 )x ON CONFLICT(tenant_id,case_id,kind) DO UPDATE SET version=excluded.version,event_id=excluded.event_id WHERE notice_signal.version<excluded.version`;
  });
}
export function startDelivery(worker: PrismaClient, db: PrismaClient) {
  let stopped = false,
    timer: ReturnType<typeof setTimeout> | undefined,
    nextCleanup = 0;
  async function loop() {
    let progress = false;
    if (Date.now() >= nextCleanup) {
      nextCleanup = Date.now() + 60000;
      try {
        await db.$executeRaw`UPDATE report_job SET content=NULL,snapshot=NULL WHERE expires_at<=clock_timestamp() AND (content IS NOT NULL OR snapshot IS NOT NULL)`;
      } catch {
        console.warn("Delivery cleanup deferred");
      }
    }
    for (const op of [...notificationOps, "delivery.EXPORT"]) {
      if (stopped) return;
      try {
        if ((await dispatch(worker, db, op)) !== "empty") progress = true;
      } catch {
        console.warn("Delivery deferred", op);
      }
    }
    if (!stopped)
      timer = setTimeout(
        () => {
          running = loop();
        },
        progress ? 25 : 1250,
      );
  }
  let running = loop();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}

type Line = {
  quantity: string;
  accepted?: string | null | undefined;
  workTypeId: string;
  unit?: string;
};
function scaled(value: string, digits: number) {
  const [whole = "", part = ""] = value.split(".");
  return BigInt(whole + part.padEnd(digits, "0"));
}
function format(value: bigint, digits: number) {
  if (!digits) return String(value);
  const str = String(value).padStart(digits + 1, "0");
  const fraction = str.slice(-digits).replace(/0+$/, "");
  return str.slice(0, -digits) + (fraction ? "," + fraction : "");
}

// Inputs share a unit and are validated decimal strings from the API.
export function sumVolume(values: readonly string[]) {
  const digits = values.reduce(
    (n, v) => Math.max(n, v.split(".")[1]?.length ?? 0),
    0,
  );
  return format(
    values.reduce((sum, v) => sum + scaled(v, digits), BigInt(0)),
    digits,
  ).replace(",", ".");
}
// Both quantities must use the same unit. A negative remainder indicates excess.
export function subtractVolume(total: string, part: string) {
  const digits = Math.max(
    total.split(".")[1]?.length ?? 0,
    part.split(".")[1]?.length ?? 0,
  );
  const left = scaled(total, digits) - scaled(part, digits);
  return left < BigInt(0) ? null : format(left, digits).replace(",", ".");
}

// A partial review must leave a strictly positive amount to correct.
export function returnedVolume(quantity: string, accepted: string) {
  if (!/^(0|[1-9][0-9]*)([.][0-9]+)?$/.test(accepted)) return null;
  const digits = Math.max(
    quantity.split(".")[1]?.length ?? 0,
    accepted.split(".")[1]?.length ?? 0,
  );
  const whole = scaled(quantity, digits),
    part = scaled(accepted, digits);
  if (!part || part >= whole) return null;
  return format(whole - part, digits).replace(",", ".");
}

// CSS widths use a decimal point regardless of the display locale.
export function progressWidth(accepted: string, quantity: string) {
  if (![accepted, quantity].every((v) => /^\d+(?:\.\d+)?$/.test(v)))
    return "0%";
  const digits = Math.max(
    accepted.split(".")[1]?.length ?? 0,
    quantity.split(".")[1]?.length ?? 0,
  );
  const plan = scaled(quantity, digits),
    done = scaled(accepted, digits);
  return !plan || done > plan
    ? "0%"
    : format((done * BigInt(1000)) / plan, 1).replace(",", ".") + "%";
}

// Only the current accepted balance belongs in the numerator. Never sum percentages.
export function measure(lines: readonly Line[]) {
  const first = lines[0];
  if (
    !first ||
    lines.some(
      (x) =>
        x.workTypeId !== first.workTypeId ||
        x.unit !== first.unit ||
        x.accepted == null,
    )
  )
    return null;
  let digits = 0;
  for (const x of lines)
    for (const v of [x.quantity, x.accepted!]) {
      if (!/^\d+(\.\d+)?$/.test(v)) return null;
      digits = Math.max(digits, v.split(".")[1]?.length ?? 0);
    }
  let done = BigInt(0),
    plan = BigInt(0);
  for (const x of lines) {
    const a = scaled(x.accepted!, digits),
      q = scaled(x.quantity, digits);
    if (a > q) return null;
    done += a;
    plan += q;
  }
  if (!plan) return null;
  return {
    work: first.workTypeId,
    accepted: format(done, digits),
    quantity: format(plan, digits),
    percent: format((done * BigInt(1000)) / plan, 1) + "%",
    complete: done === plan,
  };
}

type Task = { deadline: string; obstacle: string | null; state: string };
export function phase(
  lines: readonly (Line & { id: string; deadline: string })[],
  jobs: ReadonlyMap<string, readonly Task[]> | undefined,
  today: string,
) {
  if (!lines.length) return 1;
  const open = lines.filter((x) => !measure([x])?.complete);
  if (!open.length) return 7;
  const tasks = open.flatMap((x) => jobs?.get(x.id) ?? []);
  if (tasks.some((t) => t.obstacle)) return 6;
  if ([...open, ...tasks].some((x) => x.deadline < today)) return 5;
  if (tasks.some((t) => t.state === "IN_PROGRESS")) return 4;
  return tasks.length ? 3 : 2;
}

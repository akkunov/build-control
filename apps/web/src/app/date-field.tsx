"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";

const labels = {
  ru: {
    day: "ДД.ММ.ГГГГ",
    time: "ЧЧ:ММ:СС",
    invalid: "Введите существующую дату в указанном формате",
    limit: "Дата должна быть не позднее",
  },
  ky: {
    day: "КК.АА.ЖЖЖЖ",
    time: "СС:ММ:СС",
    invalid: "Көрсөтүлгөн форматта жарактуу күндү киргизиңиз",
    limit: "Бул күндөн кеч болбошу керек",
  },
};
export const DateLanguage = createContext<keyof typeof labels>("ru");
export function displayDate(iso: string) {
  return iso
    .replace(/^(\d{4})-(\d{2})-(\d{2})/, "$3.$2.$1")
    .replace(/T(\d{2}:\d{2}:\d{2})(?:\.\d+)?Z$/, " $1 UTC");
}
function parse(raw: string, time: boolean) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})(?: (\d{2}):(\d{2}):(\d{2}))?$/.exec(
    raw,
  );
  if (!m || !!m[4] !== time || m[3] === "0000") return "";
  const day = [m[3], m[2], m[1]].join("-");
  const date = day + "T" + (time ? m.slice(4).join(":") : "00:00:00");
  const parsed = new Date(date + "Z");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 19) !== date
  )
    return "";
  return time ? date : day;
}
type Props = {
  name?: string;
  required?: boolean;
  max?: string | undefined;
  defaultValue?: string | undefined;
  value?: string | undefined;
  onValue?: (iso: string) => void;
  time?: boolean;
};
export function DateField({
  name,
  required,
  max,
  defaultValue,
  value,
  onValue,
  time = false,
}: Props) {
  const l = labels[useContext(DateLanguage)];
  const format = l.day + (time ? " " + l.time : "");
  const initial = displayDate(
    (value ?? defaultValue ?? "").slice(0, time ? 19 : 10),
  ).replace("T", " ");
  const [raw, setRaw] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const iso = parse(raw, time);
  const error =
    raw && !iso
      ? l.invalid + " · " + format
      : max && iso > max
        ? l.limit + " " + displayDate(max)
        : "";
  useEffect(() => {
    setRaw(initial);
  }, [initial]);
  useEffect(() => {
    ref.current?.setCustomValidity(error);
  }, [error]);
  useEffect(() => {
    const form = ref.current?.form;
    function reset() {
      setRaw(initial);
    }
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initial]);
  return (
    <>
      <input
        ref={ref}
        type="text"
        data-date={name ?? ""}
        placeholder={format}
        title={format}
        required={required}
        autoComplete="off"
        value={raw}
        onChange={(e) => {
          const next = e.currentTarget.value;
          setRaw(next);
          const parsed = parse(next, time);
          if (!next || parsed) onValue?.(parsed);
        }}
      />
      {name && <input type="hidden" name={name} value={iso} />}
      {error && <small role="alert">{error}</small>}
    </>
  );
}

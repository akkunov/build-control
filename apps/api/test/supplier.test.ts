import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { supplierForm } from "@build-control/contracts/reports";
import {
  supplierHtml,
  supplierWorkbook,
} from "../src/modules/delivery/supplier-render.js";

const paper = supplierForm.parse({
  kind: "REPLENISHMENT",
  language: "ky",
  title: "Өтүнмө",
  organization: "A&B",
  scope: "<X>",
  subtitle: "v1",
  labels: {
    category: "Категория",
    material: "Материал",
    quantity: "Саны",
    unit: "Өлчөм бирдиги",
  },
  rows: [
    {
      category: "A",
      material: "=1+2 <tag> _x000A_",
      quantity: "9007199254740993.01",
      unit: "кг",
    },
    { category: "A", material: "@demo", quantity: "0.075", unit: "кг" },
    {
      category: "B",
      material: "<img src=x>",
      quantity: "0.0000000000000001",
      unit: "м²",
    },
  ],
});
test("Supplier workbook preserves literal names and exact decimals, without formulas or external links", () => {
  const bytes = supplierWorkbook(paper);
  let offset = 0,
    xml = "";
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const start = offset + 30 + bytes.readUInt16LE(offset + 26);
    offset = start + bytes.readUInt32LE(offset + 18);
    xml += inflateRawSync(bytes.subarray(start, offset)).toString();
  }
  assert.match(xml, /autoFilter ref="A5:D8"/);
  assert.ok(xml.includes("=1+2 &lt;tag&gt; _x005F_x000A_"));
  assert.ok(xml.includes("A&amp;B") && xml.includes("Өлчөм бирдиги"));
  assert.match(
    xml,
    /C6"[^>]+t="inlineStr"[^<]*<is><t[^>]*>9007199254740993,01</,
  );
  assert.match(xml, /C7"[^>]+t="n"><v>0\.075<\/v>/);
  assert.ok(xml.includes("0,0000000000000001"));
  assert.doesNotMatch(xml, /<f[ >]|<img|externalLink|TargetMode="External"/);
});
test("Supplier PDF has one heading per category, escaped text and no combined quantity across units", () => {
  const html = supplierHtml(paper);
  assert.equal(html.match(/class="category"/g)?.length, 2);
  assert.equal(html.match(/<td class="qty">/g)?.length, 3);
  assert.ok(
    html.includes("&lt;img src=x&gt;") && html.includes("9007199254740993,01"),
  );
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /default-src 'none'/);
});

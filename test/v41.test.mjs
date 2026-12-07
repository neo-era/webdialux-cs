// v4.1 — Xuất cả kết quả bộ đèn KHÔNG ĐẠT (bảng app + sheet "Chấm điểm chi tiết"); điểm/hạng chỉ tính cho bộ Đạt.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { COLS } from "../src/mapping.mjs";
import { buildIesIndex, runBatchRanked } from "../src/batch.mjs";
import { buildResultWorkbook } from "../src/xlsxpro.mjs";
const txt = (n) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "latin1");
const idx = buildIesIndex(["STL-STR-80W.ies", "MAGNOLIA-60W.ies", "CARINA-60W.ies"].map((n) => ({ name: n, text: txt(n) })));
const row = (cls, S) => ({ [COLS.tuyen]: `T ${cls} ${S}`, [COLS.H]: 8.5, [COLS.vuon]: 1.5, [COLS.width]: 8, [COLS.spacing]: S, [COLS.setback]: 0.5, [COLS.arrangement]: "1 bên", [COLS.lanes]: 2, [COLS.roadClass]: cls, [COLS.tilt]: 5 });

test("Chấm điểm chi tiết: có cả dòng Không đạt (đủ Ltb/Uo/Ul/TI/SR), không điểm/hạng; tuyến không bộ nào đạt vẫn có số liệu từng đèn", async () => {
  const rows = [row("C3", 30), row("C1", 40)];
  const res = runBatchRanked(rows, idx, { MF: 0.8 });
  assert.ok(res[0].options.some((o) => !o.pass) && res[0].options.some((o) => o.pass), "tuyến 1 có cả Đạt và Không đạt");
  assert.ok(res[1].options.every((o) => !o.pass), "tuyến 2 không bộ nào đạt");
  const wb = await buildResultWorkbook(ExcelJS, { results: res, rows });
  const w = XLSX.read(await wb.xlsx.writeBuffer(), { type: "buffer" });
  const a = XLSX.utils.sheet_to_json(w.Sheets["Chấm điểm chi tiết"], { header: 1, defval: null, raw: true }).slice(4).filter((r) => r[21]);
  assert.equal(a.length, res[0].options.length + res[1].options.length);
  const fails = a.filter((r) => r[28] === "KHÔNG ĐẠT");
  assert.ok(fails.length >= res[1].options.length);
  for (const r of fails) { assert.ok(typeof r[22] === "number" && typeof r[25] === "number", "có Ltb, TI"); assert.ok(r[36] == null || r[36] === "", "không hạng"); assert.ok(r[37] == null || r[37] === ""); }
});

test("bảng trên app: hiện cả bộ Không đạt, tô đỏ chỉ tiêu rớt", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /const opts=\(r\.options\|\|\[\]\)\.filter\(o=>!o\.missing && o\.Ltb!=null\);/);
  assert.match(html, /tr\.className="failrow"/);
  assert.match(html, /r2\(o\.Uo\)<q\.Uo/);
  assert.doesNotMatch(html, /bỏ hẳn các bộ rớt/);
});

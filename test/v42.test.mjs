// v4.2 — Nhiệt độ màu CCT / CRI ghi trong file (cả file tổng hợp nhiều dòng đèn) được giữ để in báo cáo & tô màu 3D.
import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { COLS } from "../src/mapping.mjs";
import { buildTongHopWorkbook, TH_SHEET } from "../src/tonghop.mjs";
import { convertRawSheets } from "../src/rawImport.mjs";
import { lampRows } from "../src/batch.mjs";

const route = (o, lamps) => Object.defineProperty({ ...o }, "__lamps", { value: lamps, enumerable: false });
const geo = { STT: 1, [COLS.tuyen]: "A", [COLS.H]: 12, [COLS.width]: 20, [COLS.spacing]: 40, [COLS.arrangement]: "giữa", [COLS.medianW]: 1, "CCT (K)": 3000, CRI: 70 };
async function aoa(wb) { const w = XLSX.read(await wb.xlsx.writeBuffer(), { type: "buffer" }); return w.SheetNames.map((n) => ({ name: n, aoa: XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, defval: null, raw: true }) })); }

test("file tổng hợp: CCT/CRI của tuyến và từng dòng đèn đọc lại đúng", async () => {
  const R = route(geo, [{ model: "CARINA", power: 180 }, { model: "TEMBIN", power: 180, cct: 4000 }]);
  const out = convertRawSheets(await aoa(await buildTongHopWorkbook(ExcelJS, { rows: [R] })), { keepLamps: true });
  const r = out.rows[0];
  assert.equal(r["CCT (K)"], 3000); assert.equal(r.CRI, 70);
  assert.deepEqual(r.__lamps.map((l) => l.cct), [3000, 4000]);
  const f = lampRows(r);
  assert.deepEqual(f.map((x) => x["CCT (K)"]), [3000, 4000]);
});

test("chuyển Excel thô (1 dòng/tuyến, bỏ trống bộ đèn): vẫn giữ CCT", async () => {
  const out = convertRawSheets(await aoa(await buildTongHopWorkbook(ExcelJS, { rows: [route(geo, [])] })));
  assert.equal(out.rows[0]["CCT (K)"], 3000);
  assert.ok(!out.info.ignored.some((x) => /CCT/.test(x)));
});

// v4.3 — Nhập tuyến đường trực tiếp trên app (lõi thuần src/manualRoute.mjs)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { COLS, rowToGeometry } from "../src/mapping.mjs";
import { TEMPLATE_HEAD, buildTemplateWorkbook } from "../src/template.mjs";
import { buildIesIndex, runBatch, runBatchRanked } from "../src/batch.mjs";
import {
  FIELDS, STORE_KEY, parseNum, emptyRoute, validateRoute, routeToRow, rowToRoute,
  routesToRows, sheetAoA, loadRoutes, saveRoutes, previewGeometry, runnableRows,
} from "../src/manualRoute.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const iesDir = join(here, "../data/ies");
const idx = buildIesIndex(readdirSync(iesDir).filter((f) => f.endsWith(".ies")).map((f) => ({ name: f, text: readFileSync(join(iesDir, f), "utf8") })));

const R1 = { ...emptyRoute(), tuyen: "Đường thử <b>1</b>", H: "7,5", vuon: "1,5", setback: "0,5", width: "7", spacing: "35", lanes: "2",
  arrangement: "1 bên", dpc: "không", loaituyen: "Đường khu vực", sidewalk: "3" };
const R2 = { ...emptyRoute(), tuyen: "Đường thử 2", H: "10.5", vuon: "1.5", setback: "1", width: "14", spacing: "35", lanes: "4",
  arrangement: "đối xứng", dpc: "có", medianW: "3", roadClass: "B1", tilt: "5", sidewalk: "4" };

const fakeStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test("FIELDS một nguồn: mọi cột đều là cột của file mẫu DU LIEU TUYEN", () => {
  for (const f of FIELDS) assert.ok(TEMPLATE_HEAD.includes(f.col), `cột "${f.col}" không có trong file mẫu`);
  for (const k of ["tuyen", "H", "width", "spacing"]) assert.ok(FIELDS.find((f) => f.key === k).req, `${k} phải bắt buộc`);
  for (const k of Object.keys(COLS)) if (k !== "stt") assert.ok(FIELDS.find((f) => f.key === k), `thiếu trường ${k}`);
});

test("parseNum: dấu phẩy thập phân, trống, chữ hỏng", () => {
  assert.equal(parseNum("7,5"), 7.5); assert.equal(parseNum(" 10.5 "), 10.5); assert.equal(parseNum(12), 12);
  assert.equal(parseNum(""), null); assert.equal(parseNum(null), null); assert.equal(parseNum("   "), null);
  assert.ok(Number.isNaN(parseNum("abc"))); assert.ok(Number.isNaN(parseNum("7,5m2")));
});

test("validateRoute: lỗi chặn khi thiếu bắt buộc / ≤ 0 / không phải số", () => {
  const v0 = validateRoute(emptyRoute());
  for (const k of ["tuyen", "H", "width", "spacing"]) assert.ok(v0.errors[k], `phải báo lỗi ${k}`);
  assert.equal(v0.ok, false);
  const v1 = validateRoute({ ...R1, H: "0" }); assert.ok(v1.errors.H);
  const v2 = validateRoute({ ...R1, spacing: "-3" }); assert.ok(v2.errors.spacing);
  const v3 = validateRoute({ ...R1, width: "bảy" }); assert.ok(v3.errors.width);
  const v4 = validateRoute({ ...R1, mf: "1,5" }); assert.ok(v4.errors.mf);
  const v5 = validateRoute({ ...R1, tilt: "95" }); assert.ok(v5.errors.tilt);
  assert.equal(validateRoute(R1).ok, true);
  assert.deepEqual(validateRoute(R1).errors, {});
});

test("validateRoute: cảnh báo không chặn (ngoài khoảng hợp lý + cảnh báo của rowToGeometry)", () => {
  const v = validateRoute({ ...R1, H: "25" });
  assert.equal(v.ok, true);
  assert.ok(v.warnings.some((w) => /độ cao/i.test(w)), v.warnings.join(" | "));
  const sh = validateRoute({ ...R1, spacing: "50" });
  assert.equal(sh.ok, true);
  assert.ok(sh.warnings.some((w) => /S\/H/.test(w)), sh.warnings.join(" | "));
  const g = validateRoute({ ...R1, arrangement: "giữa", medianW: "" });
  assert.ok(g.warnings.some((w) => /dải phân cách/.test(w)));
  const s = validateRoute({ ...R1, setback: "5", sidewalk: "3" });
  assert.ok(s.warnings.some((w) => /vỉa hè/.test(w)));
});

test("validateRoute: cấp đường app sẽ dùng + nguồn", () => {
  assert.deepEqual([validateRoute(R1).roadClass, validateRoute(R1).classSource], ["D1", "loại tuyến"]);
  assert.deepEqual([validateRoute(R2).roadClass, validateRoute(R2).classSource], ["B1", "cột"]);
  const g = validateRoute({ ...R1, loaituyen: "" });
  assert.equal(g.classSource, "hình học");
});

test("routeToRow / rowToRoute: vòng tròn, số là number, ô trống không ghi", () => {
  const row = routeToRow(R1, 3);
  assert.equal(row.STT, 3); assert.equal(row[COLS.H], 7.5); assert.equal(row[COLS.width], 7);
  assert.equal(row[COLS.tuyen], "Đường thử <b>1</b>");
  assert.ok(!(COLS.tilt in row), "góc nghiêng trống → không ghi (app tự quét)");
  assert.ok(!(COLS.rot in row), "góc xoay trống → không ghi (tự nhận IES)");
  const back = rowToRoute(row);
  for (const k of ["tuyen", "arrangement", "dpc", "loaituyen"]) assert.equal(back[k], R1[k]);
  assert.equal(parseNum(back.H), 7.5);
  // dữ liệu đọc từ Excel vào form
  const r2 = rowToRoute({ STT: 9, [COLS.tuyen]: "X", [COLS.H]: 9, [COLS.tilt]: 0 });
  assert.equal(r2.tilt, "0");
});

test("B1: nhập qua form == nhập qua file Excel mẫu — kết quả trùng hệt (Từng phương án + Đa phương án)", async () => {
  const rows = routesToRows([R1, R2]);
  // đường form: sheet dựng trong bộ nhớ bằng SheetJS
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetAoA(rows)), "DU LIEU TUYEN");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const formRows = XLSX.utils.sheet_to_json(XLSX.read(buf, { type: "array" }).Sheets["DU LIEU TUYEN"], { defval: null });
  // đường file mẫu: người dùng điền file mẫu (ExcelJS) rồi nạp lại
  const tb = XLSX.read(await (await buildTemplateWorkbook(ExcelJS, { rows })).xlsx.writeBuffer(), { type: "buffer" });
  const fileRows = XLSX.utils.sheet_to_json(tb.Sheets["DU LIEU TUYEN"], { defval: null });
  assert.equal(formRows.length, 2); assert.equal(fileRows.length, 2);
  const opt = { MF: 0.8, q0: 0.08 };
  const pick = (r) => [r.roadClass, r.Ltb, r.Uo, r.Ul, r.TI, r.SR, r.pass, r.tilt, r.iesName];
  const a = runBatch(formRows, idx, opt), b = runBatch(fileRows, idx, opt);
  assert.deepEqual(a.map(pick), b.map(pick));
  assert.ok(a.every((r) => r.Ltb > 0), "phải tính ra kết quả");
  const ra = runBatchRanked(formRows, idx, opt), rb = runBatchRanked(fileRows, idx, opt);
  assert.deepEqual(ra.map((r) => r.options.map((o) => [o.iesName, o.Ltb, o.Uo, o.pass])), rb.map((r) => r.options.map((o) => [o.iesName, o.Ltb, o.Uo, o.pass])));
  // cùng hình học với rowToGeometry trên dòng gốc
  assert.deepEqual(rowToGeometry(formRows[1]).input, rowToGeometry(rows[1]).input);
});

test("C1: lưu/đọc localStorage — vòng tròn, có phiên bản, dữ liệu hỏng không làm sập", () => {
  const st = fakeStore();
  assert.deepEqual(loadRoutes(st), []);
  saveRoutes(st, [R1, R2]);
  assert.ok(st.m.has(STORE_KEY)); assert.match(STORE_KEY, /_v\d+$/);
  const back = loadRoutes(st);
  assert.equal(back.length, 2); assert.equal(back[0].tuyen, R1.tuyen); assert.equal(back[1].medianW, "3");
  st.setItem(STORE_KEY, "{hỏng"); assert.deepEqual(loadRoutes(st), []);
  st.setItem(STORE_KEY, JSON.stringify({ v: 1, routes: [null, 5, { tuyen: 7, H: {} }, R1] }));
  const r = loadRoutes(st);
  assert.equal(r.length, 2); assert.equal(r[0].tuyen, "7"); assert.equal(r[0].H, ""); assert.equal(r[1].tuyen, R1.tuyen);
  // storage ném lỗi (Safari riêng tư) → không sập
  const bad = { getItem() { throw new Error("x"); }, setItem() { throw new Error("quota"); } };
  assert.deepEqual(loadRoutes(bad), []); assert.equal(saveRoutes(bad, [R1]), false);
});

test("C2: Tải Excel dữ liệu → nạp lại ra đúng các tuyến", async () => {
  const rows = routesToRows([R1, R2]);
  const tb = XLSX.read(await (await buildTemplateWorkbook(ExcelJS, { rows })).xlsx.writeBuffer(), { type: "buffer" });
  const back = XLSX.utils.sheet_to_json(tb.Sheets["DU LIEU TUYEN"], { defval: null }).map(rowToRoute);
  assert.equal(back.length, 2);
  for (const k of ["tuyen", "arrangement", "dpc", "roadClass"]) assert.equal(back[1][k], R2[k]);
  for (const k of ["H", "width", "spacing", "medianW", "tilt"]) assert.equal(parseNum(back[1][k]), parseNum(R2[k]));
});

test("previewGeometry: số liệu vẽ mặt cắt", () => {
  const p = previewGeometry(R2);
  assert.equal(p.W, 14); assert.equal(p.lanes, 4); assert.equal(p.medianW, 3); assert.equal(p.kind, "opposite"); assert.equal(p.H, 10.5);
  const q = previewGeometry({ ...R1, width: "", lanes: "" });
  assert.equal(q.W, null);
  const c = previewGeometry({ ...R2, arrangement: "giữa", medianW: "" });
  assert.equal(c.kind, "center"); assert.equal(c.medianW, 2);
});

test("loại cột một nguồn với file mẫu (NUM1 = số thực, NUM0 = số nguyên)", async () => {
  const { NUM1, NUM0 } = await import("../src/template.mjs");
  for (const f of FIELDS) {
    if (NUM1.has(f.col)) assert.equal(f.type, "num", f.col);
    else if (NUM0.has(f.col)) assert.equal(f.type, "int", f.col);
    else assert.ok(f.type === "text" || f.type === "select", f.col);
  }
});

test("lỗi chặn theo chuyên gia: ô tuỳ chọn hỏng, số làn/đèn không nguyên ≥ 1, góc nghiêng 0–45°", () => {
  assert.ok(validateRoute({ ...R1, vuon: "1,5a" }).errors.vuon);
  assert.ok(validateRoute({ ...R1, sidewalk: "1.234,5" }).errors.sidewalk);
  assert.ok(validateRoute({ ...R1, lanes: "2,5" }).errors.lanes);
  assert.ok(validateRoute({ ...R1, lanes: "0" }).errors.lanes);
  assert.ok(validateRoute({ ...R1, perPole: "0" }).errors.perPole);
  assert.ok(validateRoute({ ...R1, tilt: "-5" }).errors.tilt);
  assert.ok(validateRoute({ ...R1, tilt: "50" }).errors.tilt);
  assert.ok(!validateRoute({ ...R1, tilt: "45" }).errors.tilt);
  assert.ok(!validateRoute({ ...R1, tilt: "0" }).errors.tilt);
});

test("ngưỡng cảnh báo theo chuyên gia (không chặn)", () => {
  const W = (o) => validateRoute({ ...R1, ...o }).warnings.join(" | ");
  assert.match(W({ spacing: "40" }), /S\/H = 5,33 > 5/);              // 40/7,5
  assert.doesNotMatch(W({ spacing: "35" }), /S\/H/);                     // 4,67 — file mẫu không bị báo
  assert.match(W({ spacing: "12" }), /S\/H = 1,6 < 2/);
  assert.match(W({ spacing: "65", H: "12" }), /Khoảng cách trụ S 65 m > 60 m/);
  assert.match(W({ width: "10" }), /W\/H = 1,33 > 1,2/);                // 1 bên
  assert.doesNotMatch(W({ width: "10", arrangement: "so le" }), /W\/H/);
  assert.match(W({ width: "7", lanes: "1" }), /Bề rộng mỗi làn = 7 m/);
  assert.match(W({ vuon: "3,5", setback: "0,5" }), /Độ vươn 3,5 m > 3 m/);
  assert.match(W({ vuon: "0,5", setback: "1,5" }), /lùi sau mép/);
  assert.match(W({ tilt: "20" }), /chói/);
  assert.match(W({ mf: "0,5" }), /MF/);
  assert.match(W({ width: "30", lanes: "8", arrangement: "đối xứng", H: "12" }), /> 25 m mà không có dải phân cách/);
  assert.match(W({ dpc: "có", medianW: "3", arrangement: "đối xứng" }), /Dải phân cách không đưa vào tính/);
  assert.doesNotMatch(W({ dpc: "có", medianW: "3", arrangement: "giữa" }), /không đưa vào tính/);
});

test("giá trị app tự gán + nhãn cấp đường tạm đoán", () => {
  const v = validateRoute({ ...emptyRoute(), tuyen: "x", H: "8", width: "7", spacing: "30" });
  const d = v.defaults.join(" | ");
  for (const k of [/vươn 0/, /sát mép/, /số làn ≈ 2/, /MF chung/, /1 đèn/, /nghiêng tự quét/, /xoay tự nhận/, /tự chọn/]) assert.match(d, k);
  assert.equal(v.classGuess, true); assert.equal(v.classSource, "hình học");
  assert.equal(validateRoute(R2).classGuess, false);
});

test("runnableRows: chỉ đưa tuyến hợp lệ, STT liên tục; 0 tuyến hợp lệ → rỗng", () => {
  const bad = { ...R1, tuyen: "Hỏng", H: "" };
  const r = runnableRows([R1, bad, R2]);
  assert.equal(r.rows.length, 2); assert.deepEqual(r.rows.map((x) => x.STT), [1, 2]); assert.deepEqual(r.skipped, ["Hỏng"]);
  assert.equal(runnableRows([bad]).rows.length, 0); assert.equal(runnableRows([]).rows.length, 0);
});

test("B1 mở rộng: 4 kiểu bố trí, ô trống nghiêng/xoay/cấp, số '7,5', có Loại tuyến — form == file mẫu", async () => {
  const base = { ...emptyRoute(), H: "9,5", vuon: "1,5", setback: "0,5", width: "10,5", spacing: "32", lanes: "3", sidewalk: "3" };
  const routes = [
    { ...base, tuyen: "1 bên", arrangement: "1 bên", loaituyen: "Đường khu vực" },
    { ...base, tuyen: "so le", arrangement: "so le", roadClass: "C2", tilt: "10" },
    { ...base, tuyen: "đối xứng", arrangement: "đối xứng", width: "14", lanes: "4", dpc: "có", medianW: "2", rot: "0" },
    { ...base, tuyen: "giữa", arrangement: "giữa", width: "20", lanes: "6", dpc: "có", medianW: "1", H: "12", spacing: "40" },
  ];
  const rows = routesToRows(routes);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetAoA(rows)), "DU LIEU TUYEN");
  const formRows = XLSX.utils.sheet_to_json(XLSX.read(XLSX.write(wb, { type: "array", bookType: "xlsx" }), { type: "array" }).Sheets["DU LIEU TUYEN"], { defval: null });
  const tb = XLSX.read(await (await buildTemplateWorkbook(ExcelJS, { rows })).xlsx.writeBuffer(), { type: "buffer" });
  const fileRows = XLSX.utils.sheet_to_json(tb.Sheets["DU LIEU TUYEN"], { defval: null });
  for (let i = 0; i < 4; i++) assert.deepEqual(rowToGeometry(formRows[i]).input, rowToGeometry(fileRows[i]).input, routes[i].tuyen);
  const opt = { MF: 0.8, q0: 0.08 }, pick = (r) => [r.status, r.roadClass, r.Ltb, r.Uo, r.Ul, r.TI, r.SR, r.tilt, r.rot, r.iesName];
  const a = runBatch(formRows, idx, opt), b = runBatch(fileRows, idx, opt);
  assert.deepEqual(a.map(pick), b.map(pick));
  assert.ok(a.every((r) => r.status === "ok"), a.map((r) => r.status + r.reason).join("; "));
  assert.equal(a[0].roadClass, "D1"); assert.equal(a[1].roadClass, "C2");
});

test("C1: lưu chỉ khoá hợp lệ, cắt 200 ký tự, bỏ __proto__", () => {
  const st = fakeStore();
  st.setItem(STORE_KEY, JSON.stringify({ v: 1, routes: [JSON.parse('{"tuyen":"' + "x".repeat(500) + '","__proto__":{"H":"9"},"evil":"1"}')] }));
  const r = loadRoutes(st);
  assert.equal(r[0].tuyen.length, 200); assert.equal(r[0].H, ""); assert.ok(!("evil" in r[0]));
});

test("nhãn CẤP ĐƯỜNG TẠM ĐOÁN có trong file kết quả Excel và PDF khi cấp lấy theo hình học", async () => {
  const { buildResultWorkbook } = await import("../src/xlsxpro.mjs");
  const guess = routesToRows([{ ...R1, loaituyen: "" }])[0];
  const res = runBatchRanked([guess], idx, { MF: 0.8, q0: 0.08 });
  assert.equal(res[0].classSource, "hình học");
  const wb = await buildResultWorkbook(ExcelJS, { results: res, rows: [guess] });
  const x = XLSX.read(await wb.xlsx.writeBuffer(), { type: "buffer" });
  const all = x.SheetNames.map((n) => XLSX.utils.sheet_to_csv(x.Sheets[n])).join("\n");
  assert.match(all, /CẤP ĐƯỜNG TẠM ĐOÁN/);
  // PDF
  const { jsPDF } = await import("jspdf"); const { createCanvas } = await import("@napi-rs/canvas");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { makeDoc, renderRoadPage } = await import("../src/report.mjs"); const font = (await import("../src/font.mjs")).default;
  const { parseIES, makeIntensity } = await import("../src/ies.mjs"); const { calcRoad } = await import("../src/engine.mjs");
  globalThis.document ??= { createElement: () => createCanvas(1, 1) };
  const ph = parseIES(readFileSync(join(here, "fixtures/MAGNOLIA-60W.ies"), "utf8"));
  const g = rowToGeometry(guess);
  const input = { ...g.input, tilt: 0, rot: 0, MF: 0.8, detail: true };
  const doc = makeDoc({ jsPDF, font });
  renderRoadPage(doc, { input, result: calcRoad({ ies: ph, ...input }), ph, makeIntensity, meta: { ...g.meta, classSource: g.classSource, autoClass: true } });
  const pdf = await getDocument({ data: new Uint8Array(doc.output("arraybuffer")), verbosity: 0 }).promise;
  const t = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => i.str).join(" ");
  assert.match(t, /TẠM ĐOÁN/);
});

test("QA: '1.234' cảnh báo nhầm phân cách nghìn; rowToRoute hiện số dấu phẩy", () => {
  assert.match(validateRoute({ ...R1, chieudai: "1.200" }).warnings.join("|"), /phân cách nghìn/);
  assert.equal(rowToRoute({ [COLS.H]: 10.25 }).H, "10,25");
  assert.equal(parseNum(rowToRoute({ [COLS.H]: 10.25 }).H), 10.25);
});

// v3.8 — Thứ tự xoay/nghiêng đúng (nghiêng luôn về phía lòng đường) + tự nhận phía chiếu ra đường của file IES.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseIES, makeIntensity } from "../src/ies.mjs";
import { calcRoad } from "../src/engine.mjs";
import { angleLumToPoint } from "../src/geometry.mjs";
import { orientIES, effectiveRot, halfFluxes } from "../src/iesOrient.mjs";
import { lampToLum } from "../src/area.mjs";
import { COLS, rowToGeometry } from "../src/mapping.mjs";
import { buildIesIndex, runBatch, runBatchRanked } from "../src/batch.mjs";
import { calcBridge } from "../src/bridge.mjs";

const F = (n) => new URL(`./fixtures/${n}`, import.meta.url);
const txt = (n) => readFileSync(F(n), "latin1");
const P = (n) => parseIES(txt(n));
const MAG = P("MAGNOLIA-60W.ies"), STL = P("STL-STR-80W.ies");
/** IES đã xoay sẵn r: I'(C) = I(C + r) (lưới C đều 0..360). */
const rotPh = (ph, r) => {
  const h = ph.hAngles; const at = (C) => { const c = ((C % 360) + 360) % 360; return ph.candela[h.indexOf(c === 360 ? 0 : c)] ?? ph.candela[h.indexOf(c)]; };
  return { ...ph, candela: h.map((C) => at(C + r) || at((C + r) % 360)) };
};
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));

test("T1/A2: 'IES gốc + Góc xoay r' == 'IES xoay sẵn r, Góc xoay 0' ở mọi góc nghiêng và mọi bố trí (nghiêng luôn về lòng đường)", () => {
  for (const arrangement of ["1 bên", "đối xứng", "so le", "giữa"]) for (const r of [90, 180, 270]) for (const tilt of [0, 5, 15]) {
    const base = { H: 9, overhang: 1, spacing: 30, width: arrangement === "giữa" ? 14 : 8, lanes: 2, arrangement, roadClass: "C2", tilt };
    const a = calcRoad({ ies: STL, ...base, rot: r }), b = calcRoad({ ies: rotPh(STL, r), ...base, rot: 0 });
    for (const k of ["Lav", "Uo", "Ul", "TI"]) assert.ok(rel(a.road[k], b.road[k]) < 1e-9, `${arrangement} r${r} t${tilt} ${k}: ${a.road[k]} vs ${b.road[k]}`);
    assert.ok(rel(a.E.avg, b.E.avg) < 1e-9);
  }
});

test("A1: rot = 0 → kết quả như cũ (không phụ thuộc thứ tự); góc nghiêng 0 → xoay trước/sau như nhau", () => {
  const base = { ies: MAG, H: 8, overhang: 1, spacing: 30, width: 7, lanes: 2, tilt: 10, arrangement: "1 bên", roadClass: "D1" };
  assert.equal(calcRoad({ ...base, rot: 0 }).E.avg, calcRoad(base).E.avg);
});

test("T2: Khu vực tự do (Hướng chiếu = xoay cả cụm trước khi nghiêng) trùng công thức cũ", () => {
  const old = (lum, Pt) => { // thứ tự v3.7: xoay rồi nghiêng
    const DEG = Math.PI / 180; let vx = Pt.x - lum.x, vy = (Pt.y - lum.y) * lum.c0dir, vz = (Pt.z ?? 0) - lum.H;
    const r = lum.r * DEG; [vx, vy] = [vx * Math.cos(r) + vy * Math.sin(r), -vx * Math.sin(r) + vy * Math.cos(r)];
    const t = -lum.tilt * DEG; [vy, vz] = [vy * Math.cos(t) - vz * Math.sin(t), vy * Math.sin(t) + vz * Math.cos(t)];
    const d = Math.hypot(vx, vy, vz); return { C: ((Math.atan2(vx, vy) / DEG % 360) + 360) % 360, gamma: Math.acos(-vz / d) / DEG };
  };
  let rnd = 7; const R = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) {
    const p = { x: R() * 50, y: R() * 50, H: 10 }, l = { aim: R() * 360, tilt: R() * 40, arm: R() * 2 };
    const lum = lampToLum(p, l), Pt = { x: R() * 60 - 5, y: R() * 60 - 5, z: 0 };
    const a = angleLumToPoint(lum, Pt), b = old({ ...lum, r: lum.aim }, Pt);
    assert.ok(Math.abs(a.gamma - b.gamma) < 1e-9 && Math.abs(((a.C - b.C + 540) % 360) - 180) < 1e-9, `${i}`);
  }
});

test("T3: tự nhận hướng — đèn quy ước C0 → 0; STL → 270; xoay giả lập nhận đúng; đèn tròn không xoay", () => {
  for (const f of readdirSync(new URL("./fixtures/", import.meta.url)).filter((x) => /\.ies$/i.test(x))) {
    const o = orientIES(P(f));
    assert.equal(o.status, "ok", f); assert.equal(o.rot, f.startsWith("STL") ? 270 : 0, f);
    assert.ok(o.ratio >= 1.5 && o.margin >= 1.15, `${f} có khoảng an toàn: ratio ${o.ratio} margin ${o.margin}`);
  }
  for (const r of [90, 180, 270]) {
    assert.equal(orientIES(rotPh(MAG, r)).rot, (360 - r) % 360, `MAG xoay ${r}`);
    assert.equal(orientIES(rotPh(STL, r)).rot, (270 - r + 360) % 360, `STL xoay ${r}`);
  }
  const round = { photometricType: 1, vAngles: [0, 45, 90], hAngles: [0], candela: [[100, 80, 0]] };
  assert.equal(orientIES(round).status, "doixung"); assert.equal(effectiveRot(null, round).warn, null);
  assert.equal(orientIES({ ...MAG, photometricType: 2 }).status, "khong-ho-tro");
});

test("T3b: vùng xám (hai nửa gần bằng nhau) → không tự xoay, có cảnh báo nhập Góc xoay", () => {
  const v = Array.from({ length: 19 }, (_, i) => i * 5), h = Array.from({ length: 13 }, (_, i) => i * 30);
  // hai búp gần bằng nhau ở C0 và C90
  const ph = { photometricType: 1, vAngles: v, hAngles: h, candela: h.map((C) => v.map((g) => 1000 * Math.cos(g * Math.PI / 360) * (1 + 0.8 * Math.max(Math.cos(C * Math.PI / 180), Math.cos((C - 90) * Math.PI / 180))))) };
  const o = orientIES(ph);
  assert.equal(o.status, "xam"); const e = effectiveRot(null, ph);
  assert.equal(e.rot, 0); assert.match(e.warn, /không xác định chắc/);
});

test("T3c: đèn chiếu lệch dọc đường (búp ở C90) → nếu tự xoay thì luôn có cảnh báo rõ", () => {
  const v = Array.from({ length: 19 }, (_, i) => i * 5), h = Array.from({ length: 13 }, (_, i) => i * 30);
  const ph = { photometricType: 1, vAngles: v, hAngles: h, candela: h.map((C) => v.map((g) => 1000 * Math.cos(g * Math.PI / 360) * (1 + 0.8 * Math.cos((C - 90) * Math.PI / 180)))) };
  const e = effectiveRot(null, ph);
  if (e.rot) { assert.equal(e.auto, true); assert.match(e.warn, /tự xoay 90°/); }
});

test("T4: Từng phương án — ô Góc xoay trống với STL == nhập tay 270; ô = 0 → như cũ + cảnh báo", () => {
  const idx = buildIesIndex([{ name: "STL-STR-80W.ies", text: txt("STL-STR-80W.ies") }]);
  const row = { [COLS.tuyen]: "x", [COLS.H]: 9, [COLS.vuon]: 1.5, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.setback]: 0.5, [COLS.arrangement]: "1 bên", [COLS.lanes]: 2, [COLS.roadClass]: "C2", [COLS.tilt]: 5 };
  const [blank, r270, r0] = runBatch([{ ...row }, { ...row, [COLS.rot]: 270 }, { ...row, [COLS.rot]: 0 }], idx);
  assert.equal(blank.rot, 270); assert.equal(blank.rotAuto, true); assert.match(blank.rotWarn, /tự xoay 270/);
  assert.equal(blank.Ltb, r270.Ltb); assert.equal(blank.Uo, r270.Uo); assert.equal(r270.rotAuto, false); assert.equal(r270.rotWarn, null);
  assert.equal(r0.rot, 0); assert.match(r0.rotWarn, /Góc xoay = 0/);
  assert.ok(blank.En > r0.En, "xoay đúng hướng → độ rọi mặt đường cao hơn");
  // MAGNOLIA (quy ước C0): ô trống → không xoay, không cảnh báo
  const idxM = buildIesIndex([{ name: "MAGNOLIA-60W.ies", text: txt("MAGNOLIA-60W.ies") }]);
  const m = runBatch([{ ...row, [COLS.model]: "MAGNOLIA" }], idxM)[0];
  assert.equal(m.rot, 0); assert.equal(m.rotAuto, false); assert.equal(m.rotWarn, null);
});

test("T4b: Đa phương án — mỗi IES tự xoay riêng; input của tuyến mang góc xoay của đèn được chọn", () => {
  const idx = buildIesIndex(["STL-STR-80W.ies", "MAGNOLIA-60W.ies"].map((n) => ({ name: n, text: txt(n) })));
  const row = { [COLS.tuyen]: "x", [COLS.H]: 9, [COLS.vuon]: 1.5, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.setback]: 0.5, [COLS.arrangement]: "1 bên", [COLS.lanes]: 2, [COLS.roadClass]: "D1", [COLS.tilt]: 0 };
  const [r] = runBatchRanked([row], idx);
  const s = r.options.find((o) => /STL/.test(o.iesName)), m = r.options.find((o) => /MAGNOLIA/.test(o.iesName));
  assert.equal(s.rot, 270); assert.equal(m.rot, 0);
  if (r.chosen) assert.equal(r.input.rot, r.chosen.rot);
});

test("T6: engine từ chối góc xoay null (không lặng lẽ thành 0)", () => {
  const g = rowToGeometry({ [COLS.H]: 9, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.tilt]: 0 }).input;
  assert.equal(g.rot, null);
  assert.throws(() => calcRoad({ ies: MAG, ...g }), /Góc xoay/);
});

test("T7: Cầu — ô góc xoay trống tự xoay STL, có cảnh báo; nhập số thì dùng số", () => {
  const b = { length: 120, width: 9, lanes: 2, walk: 1.5, guard: 0.5, spacing: 30, arrangement: "1 bên", H: 10, arm: 1.5, tilt: 0, roadClass: "C1", grade: 0, Rv: 0 };
  const a = calcBridge({ ...b, rot: null, ies: STL }), m = calcBridge({ ...b, rot: 270, ies: STL }), z = calcBridge({ ...b, rot: 0, ies: STL });
  assert.equal(a.rot, 270); assert.ok(a.warnings.some((w) => /tự xoay 270/.test(w)));
  assert.equal(a.road.Lav, m.road.Lav);
  assert.ok(z.warnings.some((w) => /Góc xoay = 0/.test(w)));
});

test("T8: mỗi bộ trắc quang chỉ nhận hướng 1 lần (bộ nhớ đệm)", () => {
  const ph = P("SL-70W.ies");
  const a = orientIES(ph), b = orientIES(ph);
  assert.equal(a, b);
});

test("IES đối xứng qua mặt phẳng 90–270: cường độ tại C, 180−C khớp nhau và đúng số liệu", () => {
  const v = [0, 30, 60, 90], h = [90, 135, 180, 225, 270];
  const cand = h.map((C, i) => v.map((g, j) => 100 * (i + 1) + j));
  const ph = { photometricType: 1, vAngles: v, hAngles: h, candela: cand };
  const I = makeIntensity(ph);
  assert.equal(I(180, 30), cand[2][1]);
  assert.equal(I(0, 30), cand[2][1], "C0 ↔ C180");
  assert.equal(I(45, 60), I(135, 60));
  assert.equal(I(315, 60), I(225, 60));
  assert.equal(I(90, 0), cand[0][0]);
});

test("index.html: PDF dùng cùng hàm effectiveRot; bảng hiển thị góc xoay tự nhận; báo hướng khi nạp IES", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /effectiveRot\(input\.rot, j\.e\.ph\)/);
  assert.match(html, /tự nhận hướng IES/);
  assert.match(html, /orientIES\(e\.ph\)/);
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /iesOrient\.mjs/);
});

test("QA vòng 2: file tổng hợp — ô Góc xoay ghi theo TỪNG dòng đèn; PDF lấy góc xoay của đèn được chọn", async () => {
  const { addTongHopResultSheet, TH_SHEET, TH_FIRST, thCol } = await import("../src/tonghop.mjs");
  const ExcelJS = (await import("exceljs")).default;
  const idx = buildIesIndex(["STL-STR-80W.ies", "MAGNOLIA-60W.ies"].map((n) => ({ name: n, text: txt(n) })));
  const R = { [COLS.stt]: 1, [COLS.tuyen]: "x", [COLS.H]: 9, [COLS.vuon]: 1.5, [COLS.width]: 7, [COLS.spacing]: 25, [COLS.setback]: 0.5, [COLS.arrangement]: "1 bên", [COLS.lanes]: 2, [COLS.roadClass]: "C3", [COLS.rot]: 90 };
  Object.defineProperty(R, "__lamps", { value: [{ model: "MAGNOLIA", power: 60, tilt: 0, rot: null }, { fitting: "STL-STR-80W", model: null, power: 80, tilt: 0, rot: 90 }], enumerable: false });
  const res = runBatchRanked([R], idx);
  const mag = res[0].options.find((o) => /MAGNOLIA/.test(o.iesName || ""));
  assert.equal(mag.rot, 0, "dòng MAGNOLIA để trống → tự nhận 0, không lấy 90 của tuyến");
  const wb = new ExcelJS.Workbook(); addTongHopResultSheet(wb, { results: res, rows: [R] });
  const ws = wb.getWorksheet(TH_SHEET);
  const rowOf = (re) => [0, 1].map((k) => ws.getRow(TH_FIRST + k)).find((r) => re.test(String(r.getCell(27).value)));
  assert.equal(rowOf(/MAGNOLIA/).getCell(thCol(COLS.rot)).value, null);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /\[COLS\.rot\]:used\.rot/);
});

test("QA vòng 2: ô Góc xoay chữ hỏng → cảnh báo; nhập tay khác hướng tự nhận → cảnh báo", () => {
  const g = rowToGeometry({ [COLS.H]: 9, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.rot]: "abc" });
  assert.equal(g.input.rot, null); assert.ok(g.warnings.some((w) => /Góc xoay "abc" không hợp lệ/.test(w)));
  const g2 = rowToGeometry({ [COLS.H]: 9, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.rot]: "1e400" });
  assert.equal(g2.input.rot, null);
  assert.ok(rowToGeometry({ [COLS.H]: 9, [COLS.width]: 8, [COLS.spacing]: 29, [COLS.rot]: "90abc" }).warnings.some((w) => /không hợp lệ/.test(w)));
  assert.match(effectiveRot(90, STL).warn, /khác hướng/);
  assert.equal(effectiveRot(270, STL).warn, null);
});

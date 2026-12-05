// v4.0 — IES trắc quang tuyệt đối (số lumen bóng = -1): quang thông, hiệu suất, cd/klm tính từ phân bố cường độ;
// polar vẽ mặt dọc/ngang đường theo góc xoay; chú thích polar không đè bảng.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseIES, integrateFlux, makeIntensity } from "../src/ies.mjs";
import { reportData, maxIntensityPerKlm } from "../src/report.mjs";
import { calcRoad } from "../src/engine.mjs";

const P = (n) => parseIES(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "latin1"));

test("IES trắc quang tuyệt đối: quang thông = tích phân cường độ, đánh dấu fluxFromCandela", () => {
  const stl = P("STL-STR-80W.ies");
  assert.equal(stl.lumensPerLamp, -1);
  assert.equal(stl.fluxFromCandela, true);
  assert.ok(Math.abs(stl.totalLumens - integrateFlux(stl)) < 1e-6);
  assert.ok(stl.totalLumens > 10000 && stl.totalLumens < 13000, String(stl.totalLumens));
});

test("IES có khai báo lumen: giữ nguyên số khai báo", () => {
  const m = P("MAGNOLIA-60W.ies");
  assert.equal(m.fluxFromCandela, false);
  assert.equal(m.totalLumens, m.lumensPerLamp * m.numLamps);
});

test("báo cáo: có ΦLum, η, lm/W; cường độ max ≥ 80° ra cd/klm", () => {
  const stl = P("STL-STR-80W.ies");
  const input = { H: 8.5, overhang: 1, spacing: 30, width: 8, lanes: 2, arrangement: "1 bên", roadClass: "C2", tilt: 5, rot: 270 };
  const r = calcRoad({ ies: stl, ...input });
  const d = reportData(input, r, stl, { iesName: "STL.ies" });
  assert.ok(d.luminaire.phiLum > 10000); assert.equal(d.luminaire.eta, 100);
  assert.ok(Math.abs(d.luminaire.efficacy - stl.totalLumens / stl.inputWatts) < 1e-9);
  assert.equal(d.luminaire.fluxFromCandela, true);
  const v = maxIntensityPerKlm(stl, makeIntensity, 80, { tilt: 5, rot: 270 });
  assert.ok(Number.isFinite(v) && v > 0, String(v));
});

test("PDF: polar nhận góc xoay; chú thích dưới biểu đồ, có dòng * khi tính từ cường độ", () => {
  const src = readFileSync(new URL("../src/report.mjs", import.meta.url), "utf8");
  assert.match(src, /export function polarDataURL\(ph, makeIntensity, doc = globalThis\.document, rot = 0\)/);
  assert.match(src, /plane\(\(r \+ 90\) % 360, \(r \+ 270\) % 360/);
  assert.match(src, /trắc quang tuyệt đối/);
  assert.doesNotMatch(src, /M \+ 106 - 60, y \+ 71/);
});

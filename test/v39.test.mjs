// v3.9 — iPhone/iPad/Android: chọn IES bằng nhiều file (không chọn thư mục), không lọc đuôi để iOS không làm mờ file .ies/.xlsm.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("điện thoại: chọn IES = nhiều file, không webkitdirectory, không accept", () => {
  assert.match(html, /function pickFilesOnly\(\)\{[^}]*iphone\|ipad\|ipod\|android/);
  assert.match(html, /if \(pickFilesOnly\(\)\) \{ inp\.multiple=true;/);
  assert.match(html, /else \{ inp\.webkitdirectory=true; inp\.multiple=true; \}/);
});

test("điện thoại: chọn Excel không lọc đuôi; chọn nhầm file khác → báo rõ", () => {
  assert.match(html, /if\(!pickFilesOnly\(\)\) inp\.accept=".xlsx,.xlsm"/);
  assert.match(html, /không phải file Excel/);
  assert.match(html, /Không có file \.ies trong/);
});

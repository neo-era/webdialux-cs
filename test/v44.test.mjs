// v4.4 — dòng "Tham khảo REI…" trong PDF xuống dòng đủ chữ, không cắt cụt (ca Lê Hồng Phong 12-12-2026)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { jsPDF } from "jspdf";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { parseIES, makeIntensity } from "../src/ies.mjs";
import { calcRoad } from "../src/engine.mjs";
import { makeDoc, renderRoadPage } from "../src/report.mjs";
import { rowToGeometry } from "../src/mapping.mjs";
import { routeToRow, emptyRoute } from "../src/manualRoute.mjs";
import { effectiveRot } from "../src/iesOrient.mjs";
import font from "../src/font.mjs";

globalThis.document ??= { createElement: () => createCanvas(1, 1) };
const here = dirname(fileURLToPath(import.meta.url));
const ph = parseIES(readFileSync(join(here, "fixtures/STL-STR-80W.ies"), "latin1"));

test("PDF: dòng REI đủ chữ '… kết luận theo SR của QCVN 07-7.' (không '…')", async () => {
  const row = routeToRow({ ...emptyRoute(), tuyen: "Lê Hồng Phong", width: "8", lanes: "3", arrangement: "giữa", dpc: "có", medianW: "2",
    vuon: "1,5", sidewalk: "2", roadClass: "B1", spacing: "30", H: "8", tilt: "0" }, 1);
  const g = rowToGeometry(row);
  const input = { ...g.input, tilt: 0, rot: effectiveRot(null, ph).rot, MF: 0.8, q0: 0.08, detail: true };
  const result = calcRoad({ ies: ph, ...input });
  assert.ok(result.road.REI != null || result.rei != null || result.reiSides, "ca có REI");
  const doc = makeDoc({ jsPDF, font });
  renderRoadPage(doc, { input, result, ph, makeIntensity, meta: { ...g.meta, iesName: "26-4295-stl-str-80w.ies" } });
  const pdf = await getDocument({ data: new Uint8Array(doc.output("arraybuffer")), verbosity: 0 }).promise;
  let all = "";
  for (let i = 1; i <= pdf.numPages; i++) all += (await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(" ") + "\n";
  assert.match(all, /Tham khảo REI/);
  assert.match(all.replace(/\s+/g, " "), /kết luận theo SR của QCVN 07-7\./);
  assert.doesNotMatch(all, /SR của…/);
});

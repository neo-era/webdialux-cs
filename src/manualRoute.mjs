// v4.3 — Lõi THUẦN (không DOM) cho chức năng "Nhập tuyến trên app".
// Một nguồn: tên cột = COLS / TEMPLATE_HEAD của file mẫu "DU LIEU TUYEN"; luật hình học & cảnh báo = rowToGeometry.
// Tuyến nhập tay được giữ dạng CHUỖI (đúng như người dùng gõ, kể cả "7,5"); chỉ đổi sang số khi dựng dòng Excel.

import { COLS, rowToGeometry } from "./mapping.mjs";
import { TEMPLATE_HEAD, LOAI_TUYEN, NUM1, NUM0 } from "./template.mjs";
import { arrangementKind } from "./geometry.mjs";

export const STORE_KEY = "webdialux_manual_routes_v1";
export const ARRANGEMENTS = ["1 bên", "đối xứng", "so le", "giữa"];
export const CLASSES = ["A", "B1", "B2", "C1", "C2", "D1", "D2", "E"];

/**
 * Trường nhập. key = khoá COLS (hoặc khoá phụ), col = tên cột trong file mẫu.
 * type: text | num | int | select. group: nhóm hiển thị. req: bắt buộc.
 * min/max: lỗi CHẶN khi ra ngoài (giá trị vô nghĩa). soft: [lo, hi] cảnh báo KHÔNG chặn (ngoài thực hành thông dụng).
 */
export const FIELDS = [
  { key: "tuyen", col: COLS.tuyen, label: "Tên tuyến", type: "text", group: "id", req: true },
  { key: "loaituyen", col: COLS.loaituyen, label: "Loại tuyến (QCVN 07)", type: "select", options: ["", ...LOAI_TUYEN], group: "id",
    help: "App quy đổi sang cấp đường. Trống cả Loại tuyến và Cấp → app đoán theo hình học." },
  { key: "roadClass", col: COLS.roadClass, label: "Cấp đường", type: "select", options: ["", ...CLASSES], group: "id",
    help: "Chọn cấp thì app dùng thẳng, bỏ qua Loại tuyến." },

  { key: "width", col: COLS.width, label: "Độ rộng lòng đường W", unit: "m", type: "num", group: "xsec", req: true, min: 0, soft: [2, 60],
    help: "Tổng bề rộng các làn xe, KHÔNG gồm dải phân cách.", ph: "7,5" },
  { key: "lanes", col: COLS.lanes, label: "Số làn xe (cả hai chiều)", type: "int", group: "xsec", min: 1, max: 20, help: "Trống: app ước lượng W/3,5 m." },
  { key: "dpc", col: COLS.dpc, label: "Dải phân cách giữa", type: "select", options: ["không", "có"], group: "xsec" },
  { key: "medianW", col: COLS.medianW, label: "Độ rộng dải phân cách", unit: "m", type: "num", group: "xsec", min: 0, max: 100, help: "Chỉ để vẽ; bố trí giữa dùng để tính độ vươn ra khỏi dải. Trống → 2 m." },
  { key: "sidewalk", col: COLS.sidewalk, label: "Vỉa hè mỗi bên", unit: "m", type: "num", group: "xsec", min: 0, max: 50 },

  { key: "arrangement", col: COLS.arrangement, label: "Cách bố trí trụ", type: "select", options: ARRANGEMENTS, group: "pole" },
  { key: "spacing", col: COLS.spacing, label: "Khoảng cách trụ S", unit: "m", type: "num", group: "pole", req: true, min: 0, soft: [0, 60], ph: "35",
    help: "Khoảng cách trung bình giữa 2 trụ liên tiếp cùng một bên." },
  { key: "H", col: COLS.H, label: "Độ cao lắp đặt H", unit: "m", type: "num", group: "pole", req: true, min: 0, soft: [3, 20], ph: "10",
    help: "Từ mặt đường đến TÂM QUANG bộ đèn (không phải chiều cao cột)." },
  { key: "vuon", col: COLS.vuon, label: "Độ vươn", unit: "m", type: "num", group: "pole", min: -5, max: 10, soft: [-99, 3], ph: "1,5",
    help: "Hình chiếu NGANG tim trụ → tâm quang. Trống = 0." },
  { key: "setback", col: COLS.setback, label: "Tim trụ đến mép bó vỉa", unit: "m", type: "num", group: "pole", min: -5, max: 30, soft: [-99, 3], ph: "0,5",
    help: "Điểm sáng vào lòng đường = vươn − khoảng cách này. Trống = 0." },
  { key: "tilt", col: COLS.tilt, label: "Góc nghiêng bộ đèn", unit: "°", type: "num", group: "pole", min: 0, max: 45, soft: [0, 15],
    help: "Trống: app tự thử 0/5/10/15/20° và chọn góc nhỏ nhất đạt." },

  { key: "model", col: COLS.model, label: "Model bộ đèn", type: "text", group: "lum", help: "Vd MAGNOLIA, CARINA. Trống cả nhóm → app tự chọn đèn trong thư mục IES." },
  { key: "power", col: COLS.power, label: "Công suất", unit: "W", type: "num", group: "lum", min: 0, max: 2000 },
  { key: "fitting", col: COLS.fitting, label: "Tên đầy đủ bộ đèn (Fitting)", type: "text", group: "lum" },
  { key: "ncc", col: COLS.ncc, label: "Nhà cung cấp", type: "text", group: "lum" },

  { key: "rot", col: COLS.rot, label: "Góc xoay bộ đèn", unit: "°", type: "num", group: "adv", min: -360, max: 360,
    help: "Để trống: app tự nhận phía chiếu ra đường của file IES." },
  { key: "perPole", col: COLS.perPole, label: "Số bộ đèn/vị trí", type: "int", group: "adv", min: 1, max: 8 },
  { key: "mf", col: COLS.mf, label: "Hệ số bảo trì MF riêng", type: "num", group: "adv", min: 0.3, max: 1, soft: [0.6, 0.95], help: "Trống = dùng ô MF chung." },
  { key: "cct", col: "CCT (K)", label: "Nhiệt độ màu CCT", unit: "K", type: "num", group: "adv", min: 1000, max: 10000 },
  { key: "cri", col: "CRI", label: "Chỉ số hoàn màu CRI", type: "num", group: "adv", min: 0, max: 100 },
  { key: "luuluong", col: COLS.luuluong, label: "Lưu lượng xe", type: "select", options: ["", "nhiều", "ít"], group: "adv" },
  { key: "chieudai", col: "Chiều dài tuyến (m)", label: "Chiều dài tuyến", unit: "m", type: "num", group: "adv", min: 0, max: 100000 },
  { key: "slden", col: "SL đèn trình Sở (bộ)", label: "SL đèn trình Sở", unit: "bộ", type: "int", group: "adv", min: 0, max: 100000 },
];
// loại số/chữ một nguồn với file mẫu: NUM1 = số thực, NUM0 = số nguyên
for (const f of FIELDS) f.type = NUM1.has(f.col) ? "num" : NUM0.has(f.col) ? "int" : f.type;
export const GROUPS = [
  { key: "id", label: "Tuyến & cấp đường" }, { key: "xsec", label: "Mặt cắt ngang" }, { key: "pole", label: "Trụ & bố trí" },
  { key: "lum", label: "Bộ đèn — tuỳ chọn" }, { key: "adv", label: "Nâng cao" },
];
const BY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

/** "7,5" → 7.5; trống → null; chữ không phải số → NaN. */
export function parseNum(v) {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  const s = String(v).trim();
  if (!s) return null;
  if (!/^[-+]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) return NaN;
  return parseFloat(s.replace(",", "."));
}

export function emptyRoute() {
  const r = {}; for (const f of FIELDS) r[f.key] = "";
  r.arrangement = "1 bên"; r.dpc = "không";
  return r;
}

const fmt = (x) => String(Math.round(x * 100) / 100).replace(".", ",");

export const MEDIAN_NOTE = "Dải phân cách không đưa vào tính (lòng đường tính liền W) — kết quả có thể lạc quan, nên tính riêng từng chiều";
export const GUESS_NOTE = "CẤP ĐƯỜNG TẠM ĐOÁN – chưa xác nhận";

/** Kiểm tra 1 tuyến. errors (chặn lưu/chạy) theo khoá trường; warnings (không chặn); cấp đường app sẽ dùng; defaults = giá trị app tự gán. */
export function validateRoute(route) {
  const errors = {}, warnings = [];
  const u = (f) => (f.unit && f.unit !== "°" ? " " + f.unit : f.unit || "");
  for (const f of FIELDS) {
    const raw = route?.[f.key], s = raw == null ? "" : String(raw).trim();
    if (!s) { if (f.req) errors[f.key] = "Bắt buộc nhập"; continue; }
    if (f.type !== "num" && f.type !== "int") continue;
    const n = parseNum(s);
    if (/^\d{1,3}\.\d{3}$/.test(s)) warnings.push(`${f.label} "${s}" được đọc là ${fmt(n)} — nếu dấu chấm là phân cách nghìn, hãy gõ ${s.replace(".", "")}`);
    if (Number.isNaN(n)) { errors[f.key] = "Không phải số (vd 7,5)"; continue; }
    if (f.type === "int" && !Number.isInteger(n)) { errors[f.key] = "Phải là số nguyên"; continue; }
    if (f.req && !(n > 0)) { errors[f.key] = "Phải lớn hơn 0"; continue; }
    if (f.min != null && n < f.min) { errors[f.key] = `Phải ≥ ${fmt(f.min)}${u(f)}`; continue; }
    if (f.max != null && n > f.max) { errors[f.key] = `Phải ≤ ${fmt(f.max)}${u(f)}`; continue; }
    if (f.soft && (n < f.soft[0] || n > f.soft[1])) {
      const rng = f.soft[0] <= -99 ? `> ${fmt(f.soft[1])}${u(f)}` : f.soft[0] === 0 && f.key !== "tilt" ? `> ${fmt(f.soft[1])}${u(f)}` : `ngoài khoảng thông dụng ${fmt(f.soft[0])}–${fmt(f.soft[1])}${u(f)}`;
      warnings.push(`${f.label} ${fmt(n)}${u(f)} ${rng}${f.key === "tilt" ? " — lưu ý chói (TI) và ánh sáng hắt lên" : ""}`);
    }
  }
  const N = (k) => (errors[k] ? null : (() => { const v = parseNum(route?.[k]); return Number.isFinite(v) ? v : null; })());
  const H = N("H"), S = N("spacing"), W = N("width"), lanes = N("lanes"), vuon = N("vuon") ?? 0, setback = N("setback") ?? 0;
  const kind = arrangementKind(route?.arrangement);
  const median = kind === "center" || /^c[oó]/i.test(String(route?.dpc || "").trim());
  if (H > 0 && S > 0) {
    const r = S / H;
    if (r > 6) warnings.push(`Tỉ số S/H = ${fmt(r)} > 6 — trụ quá thưa so với độ cao, rất khó đạt Uo/Ul`);
    else if (r > 5) warnings.push(`Tỉ số S/H = ${fmt(r)} > 5 — khó đạt Uo/Ul`);
    else if (r < 2) warnings.push(`Tỉ số S/H = ${fmt(r)} < 2 — trụ rất dày, kiểm tra lại S và H`);
  }
  if (H > 0 && W > 0) {
    const lim = { single: 1.2, staggered: 1.8, opposite: 3.5, center: 3.5 }[kind];
    if (W / H > lim) warnings.push(`W/H = ${fmt(W / H)} > ${fmt(lim)} với bố trí ${String(route?.arrangement || "1 bên")} — cân nhắc đổi bố trí`);
  }
  if (W > 25 && !median) warnings.push(`W = ${fmt(W)} m > 25 m mà không có dải phân cách — kiểm tra lại`);
  if (W > 0 && lanes > 0) { const lw = W / lanes; if (lw < 2.5 || lw > 4.5) warnings.push(`Bề rộng mỗi làn = ${fmt(lw)} m ngoài 2,5–4,5 m — kiểm tra W hoặc số làn`); }
  if (kind !== "center" && vuon - setback < 0) warnings.push(`Điểm sáng lùi sau mép đường ${fmt(setback - vuon)} m (vươn < khoảng cách trụ đến mép)`);
  if (median && kind !== "center") warnings.push(MEDIAN_NOTE);
  const row = routeToRow(route || {}, 1);
  const g = rowToGeometry(row);
  for (const w of g.warnings) if (!/^thiếu |ước lượng số làn|phải > 0|ngoài khoảng thông dụng 0–30/.test(w) && !warnings.includes(w)) warnings.push(w);
  // giá trị app tự gán khi để trống (hiện cho người dùng)
  const blank = (k) => !String(route?.[k] ?? "").trim();
  const defaults = [];
  if (blank("vuon")) defaults.push("vươn 0 m");
  if (blank("setback")) defaults.push("trụ sát mép (0 m)");
  if (blank("lanes") && W > 0) defaults.push(`số làn ≈ ${Math.max(1, Math.round(W / 3.5))} (W/3,5)`);
  if (blank("arrangement")) defaults.push("bố trí 1 bên");
  if (median && blank("medianW")) defaults.push("dải phân cách 2 m");
  if (blank("mf")) defaults.push("MF chung");
  if (blank("perPole")) defaults.push("1 đèn/vị trí");
  if (blank("tilt")) defaults.push("góc nghiêng tự quét 0–20°");
  if (blank("rot")) defaults.push("góc xoay tự nhận theo IES");
  if (blank("model") && blank("fitting") && blank("power")) defaults.push("bộ đèn: app tự chọn trong thư mục IES");
  const guess = g.classSource === "hình học";
  return { ok: Object.keys(errors).length === 0, errors, warnings, defaults, roadClass: g.input.roadClass, classSource: g.classSource, classGuess: guess, input: g.input };
}

/** Tuyến (chuỗi) → dòng Excel {tên cột mẫu: giá trị}. Ô trống không ghi (giữ nghĩa "để trống" của file mẫu). */
export function routeToRow(route, stt) {
  const row = { STT: stt };
  for (const f of FIELDS) {
    const raw = route?.[f.key], s = raw == null ? "" : String(raw).trim();
    if (!s) continue;
    if (f.type === "num" || f.type === "int") { const n = parseNum(s); row[f.col] = Number.isFinite(n) ? n : s; }
    else row[f.col] = s;
  }
  return row;
}

/** Dòng Excel → tuyến (chuỗi) để sửa trong form. */
export function rowToRoute(row) {
  const r = emptyRoute();
  for (const f of FIELDS) {
    const v = row?.[f.col];
    if (v == null || String(v).trim() === "") continue;
    r[f.key] = typeof v === "number" ? String(Math.round(v * 1e6) / 1e6).replace(".", ",") : String(v).trim();
  }
  return r;
}

export const routesToRows = (routes) => routes.map((r, i) => routeToRow(r, i + 1));

/** Mảng 2 chiều cho SheetJS aoa_to_sheet: dòng 1 = TEMPLATE_HEAD (đúng cấu trúc file mẫu). */
export function sheetAoA(rows) {
  return [TEMPLATE_HEAD, ...rows.map((r) => TEMPLATE_HEAD.map((h) => (r[h] ?? null)))];
}

function clean(x) {
  if (!x || typeof x !== "object") return null;
  const r = emptyRoute();
  for (const f of FIELDS) { const v = Object.prototype.hasOwnProperty.call(x, f.key) ? x[f.key] : null; if (typeof v === "string" || (typeof v === "number" && Number.isFinite(v))) r[f.key] = String(v).slice(0, 200); }
  return r;
}

/** Đọc danh sách tuyến đã lưu. Mọi lỗi (JSON hỏng, storage bị chặn) → []. */
export function loadRoutes(storage) {
  try {
    const s = storage?.getItem(STORE_KEY);
    if (!s) return [];
    const d = JSON.parse(s);
    const arr = Array.isArray(d) ? d : Array.isArray(d?.routes) ? d.routes : [];
    return arr.map(clean).filter(Boolean);
  } catch { return []; }
}
/** Lưu; trả true/false (đầy bộ nhớ, trình duyệt chặn → false, không ném lỗi). */
export function saveRoutes(storage, routes) {
  try { storage.setItem(STORE_KEY, JSON.stringify({ v: 1, saved: Date.now(), routes: routes.map(clean).filter(Boolean) })); return true; }
  catch { return false; }
}

/** Số liệu để vẽ mặt cắt xem trước (null = chưa nhập / không hợp lệ). */
export function previewGeometry(route) {
  const n = (k) => { const v = parseNum(route?.[k]); return Number.isFinite(v) ? v : null; };
  const kind = arrangementKind(route?.arrangement);
  const hasMedian = kind === "center" || /^c[oó]/i.test(String(route?.dpc || "").trim());
  let medianW = n("medianW");
  if ((medianW == null || medianW <= 0) && hasMedian) medianW = 2;
  if (!hasMedian && !(medianW > 0)) medianW = 0;
  const W = n("width") > 0 ? n("width") : null;
  const lanes = n("lanes") > 0 ? Math.round(n("lanes")) : (W ? Math.max(1, Math.round(W / 3.5)) : null);
  return { W, lanes, medianW, sidewalk: n("sidewalk") ?? 0, kind, H: n("H"), vuon: n("vuon") ?? 0, setback: n("setback") ?? 0, S: n("spacing"),
    perPole: n("perPole") || 1 };
}

/** Các tuyến đưa sang chạy: chỉ tuyến KHÔNG có lỗi chặn; STT đánh lại liên tục. skipped = tên/vị trí tuyến bị loại. */
export function runnableRows(routes) {
  const ok = [], skipped = [];
  routes.forEach((r, i) => { if (validateRoute(r).ok) ok.push(r); else skipped.push(String(r?.tuyen || `Tuyến ${i + 1}`)); });
  return { rows: routesToRows(ok), skipped };
}

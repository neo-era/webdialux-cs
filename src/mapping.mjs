// Ánh xạ dòng Excel (file phẳng DU LIEU TUYEN) -> input hình học cho engine,
// và so khớp bộ đèn với file IES trong thư mục.

import { arrangementKind } from "./geometry.mjs";
export const COLS = {
  stt: "STT", tuyen: "Tuyến đường",
  H: "Độ cao bộ đèn (m)", vuon: "Độ vươn cần đèn (m)",
  setback: "Khoảng cách trụ đến mép đường (m)", width: "Độ rộng lòng đường (m)",
  spacing: "Khoảng cách trụ TB (m)", lanes: "Số làn xe", tilt: "Góc nghiêng bộ đèn (độ)",
  arrangement: "Cách bố trí trụ", roadClass: "Cấp đường", loaituyen: "Loại tuyến",
  dpc: "Dải phân cách giữa", luuluong: "Lưu lượng xe",
  sidewalk: "Độ rộng vỉa hè (m)", medianW: "Độ rộng dải phân cách (m)",
  rot: "Góc xoay bộ đèn (độ)", perPole: "Số bộ đèn/trụ", mf: "Hệ số bảo trì MF",
  model: "Loại đèn", fitting: "Fitting", power: "Công suất LED (W)", ncc: "Nhà cung cấp",
};

const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };

const VALID_CLASS = /^(A|B1|B2|C1|C2|D1|D2|E)$/;

/**
 * Tự phân cấp đường (QCVN 07-7:2023) từ hình học khi dữ liệu không ghi cấp.
 * Dựa vào bề rộng, số làn, dải phân cách. (Heuristic — người dùng có thể ghi đè bằng cột "Cấp đường".)
 */
export function classifyRoadClass({ width, lanes, median }) {
  const w = width || 0, L = lanes || 0;
  if (w >= 14 || L >= 4) return median ? "B1" : "B2";   // trục chính / liên khu vực
  if (w >= 10 || L >= 3) return median ? "C1" : "C2";   // cấp khu vực có buôn bán
  if (w >= 5) return "D1";                              // cấp khu vực
  return "E";                                           // nội bộ / hẻm nhỏ
}

/**
 * Quy đổi "Loại tuyến" (chữ người dùng ghi) -> cấp đường QCVN 07-7:2023.
 * Theo mô tả cấp trong tiêu chuẩn; B/C tách 1/2 theo có/không dải phân cách giữa.
 * Trả null nếu không nhận ra loại -> để lớp gọi lùi về phân theo hình học.
 */
export function classifyFromType(typeText, { median } = {}) {
  const s = String(typeText || "").toLowerCase().normalize("NFC").trim();
  if (!s) return null;
  const has = (...kw) => kw.some((k) => s.includes(k));
  // A — đường cao tốc đô thị
  if (has("cao tốc", "cao toc")) return "A";
  // E — nhóm nhà ở / nội bộ / ngõ, hẻm  (xét sớm: "nhóm nhà ở" không được rơi vào D)
  if (has("nhóm nhà ở", "nhom nha o", "nội bộ", "noi bo", "hẻm", "hem", "ngõ", "ngo", "nội khu", "noi khu", "đường nhỏ", "duong nho", "nhánh nhỏ", "nhanh nho"))
    return "E";
  // B — trục chính đô thị / chính đô thị / liên khu vực
  if (has("trục chính", "truc chinh", "chính đô thị", "chinh do thi", "liên khu vực", "lien khu vuc", "trục", "truc", "quốc lộ", "quoc lo", "đại lộ", "dai lo"))
    return median ? "B1" : "B2";
  // C — đường chính khu vực / khu vực có buôn bán, thương mại  (xét "chính khu vực" TRƯỚC "khu vực")
  if (has("chính khu vực", "chinh khu vuc", "buôn bán", "buon ban", "thương mại", "thuong mai", "chợ", "cho ", "mua sắm", "mua sam", "phố thương", "pho thuong", "thị tứ", "thi tu"))
    return median ? "C1" : "C2";
  // D — đường (cấp/phân) khu vực, khu dân cư (D1 hè sáng mặc định; D2 nếu ghi "hè tối")
  if (has("hè tối", "he toi", "ít người", "it nguoi", "vắng", "vang")) return "D2";
  if (has("phân khu vực", "phan khu vuc", "khu vực", "khu vuc", "khu dân cư", "khu dan cu", "dân cư", "dan cu", "khu ở", "khu o", "khu đô thị", "khu do thi"))
    return "D1";
  return null;
}

/** Dòng Excel -> input hình học engine (chưa gồm ies). Trả {input, warnings[]}. */
export function rowToGeometry(row) {
  const w = [];
  const H = num(row[COLS.H]);
  const vuon = num(row[COLS.vuon]) ?? 0;
  const setback = num(row[COLS.setback]) ?? 0;
  const width = num(row[COLS.width]);
  const spacing = num(row[COLS.spacing]);
  let lanes = num(row[COLS.lanes]);
  // ô trống / không phải số → null = app tự quét 0/5/10/15/20° (tiltSweep.mjs); có số (kể cả 0) → dùng đúng số đó
  let tilt = num(row[COLS.tilt]);
  const tiltRaw = row[COLS.tilt];
  if (tilt != null && typeof tiltRaw === "string" && !/^\s*-?\d+(?:[.,]\d+)?\s*(?:°|độ|do|deg)?\s*$/i.test(tiltRaw))
    w.push(`ô góc nghiêng "${tiltRaw.trim()}" có ký tự thừa — đọc thành ${tilt}°`);
  if (tilt != null && Math.abs(tilt) > 90) { w.push(`góc nghiêng ${tilt}° không hợp lệ (> 90°) — app tự quét 0/5/10/15/20°`); tilt = null; }
  if (tilt != null && (tilt < 0 || tilt > 30)) w.push(`góc nghiêng ${tilt}° ngoài khoảng thông dụng 0–30° — vẫn tính theo số đã nhập`);
  const arrangement = (row[COLS.arrangement] || "1 bên").toString().trim();

  if (H == null) w.push("thiếu Độ cao H");
  if (width == null) w.push("thiếu Độ rộng lòng đường");
  if (spacing == null) w.push("thiếu Khoảng cách trụ");
  else if (!(spacing > 0)) w.push("Khoảng cách trụ phải > 0");
  if (!lanes || lanes < 1) { lanes = Math.max(1, Math.round((width || 7) / 3.5)); w.push("ước lượng số làn"); }

  // Cấp đường — thứ tự ưu tiên:
  //  (1) cột "Cấp đường" nếu hợp lệ  -> dùng thẳng (classSource="cột")
  //  (2) cột "Loại tuyến" quy đổi được -> dùng (classSource="loại tuyến")
  //  (3) đoán theo hình học           -> (classSource="hình học")
  let roadClass = (row[COLS.roadClass] || "").toString().trim().toUpperCase();
  let autoClass = false, classSource = "cột";
  const dpc = String(row[COLS.dpc] || "").toLowerCase().trim();
  const noMedian = dpc === "" || dpc.includes("không") || dpc.includes("khong") || dpc === "0" || dpc === "no" || dpc === "false";
  const center = arrangementKind(arrangement) === "center";   // trụ trên dải phân cách → chắc chắn có dải
  const median = center || (!noMedian && (dpc.includes("có") || dpc.includes("co") || dpc.includes("yes") || dpc.includes("true") || dpc === "1"));
  // vỉa hè: dùng giới hạn dải tính SR + vẽ; dải phân cách: chỉ để vẽ (engine coi W = tổng các làn)
  const swRaw = num(row[COLS.sidewalk]);
  const sidewalk = swRaw != null && swRaw > 0 ? swRaw : null;
  const mwRaw = num(row[COLS.medianW]);
  const medianW = mwRaw != null && mwRaw > 0 ? mwRaw : null;
  if (sidewalk != null && setback > sidewalk) w.push(`khoảng cách trụ đến mép (${setback} m) lớn hơn độ rộng vỉa hè (${sidewalk} m)`);
  if (!VALID_CLASS.test(roadClass)) {
    const fromType = classifyFromType(row[COLS.loaituyen], { median });
    if (fromType) { roadClass = fromType; classSource = "loại tuyến"; }
    else { roadClass = classifyRoadClass({ width, lanes, median }); classSource = "hình học"; }
    autoClass = true;
  }

  // Tư thế lắp đặt thêm: góc xoay quanh trục đứng, số bộ đèn/trụ, MF riêng của tuyến
  // ô trống → null = app tự nhận phía chiếu ra đường của từng file IES (iesOrient.mjs); có số → dùng số đó (v3.8)
  let rot = num(row[COLS.rot]);
  { const raw = row[COLS.rot];
    if (raw != null && String(raw).trim() !== "" && (rot == null || (typeof raw === "string" && !/^\s*-?\d+(?:[.,]\d+)?\s*(?:°|độ|do|deg)?\s*$/i.test(raw)) || !isFinite(rot)))
      w.push(`ô Góc xoay "${String(raw).trim()}" không hợp lệ — ${rot != null && isFinite(rot) ? `đọc thành ${rot}°` : "coi như trống (app tự nhận hướng IES)"}`); }
  if (rot != null && !isFinite(rot)) rot = null;
  const ppRaw = num(row[COLS.perPole]);
  const perPole = ppRaw != null && ppRaw >= 1 ? Math.round(ppRaw) : 1;
  let MF = num(row[COLS.mf]);
  if (MF != null && MF > 1 && MF <= 100) MF = MF / 100;              // ghi dạng phần trăm (80 → 0,8)
  if (MF != null && !(MF >= 0.3 && MF <= 1)) { w.push(`Hệ số bảo trì MF = ${row[COLS.mf]} không hợp lệ (0,3–1) — dùng MF chung`); MF = null; }
  let overhang;
  if (center) {
    // trụ trên tim dải phân cách: điểm sáng vươn ra khỏi mép dải = vươn − ½ bề rộng dải
    const mw = medianW ?? 2;
    if (medianW == null) w.push("bố trí giữa: chưa ghi Độ rộng dải phân cách — giả định 2 m");
    overhang = vuon - mw / 2;
    if (overhang < 0) w.push(`bố trí giữa: cần vươn ${vuon} m ngắn hơn ½ dải phân cách — điểm sáng nằm trên dải`);
  } else overhang = vuon - setback; // net light-point so với mép gần
  return {
    input: { H, overhang, spacing, width, lanes, tilt, arrangement, roadClass, vuon, setback, sidewalk, median: median || center, medianW, rot, perPole, MF },
    warnings: w, autoClass, classSource,
    meta: {
      stt: row[COLS.stt], tuyen: row[COLS.tuyen], tiltAuto: tilt == null,
      model: (row[COLS.model] || "").toString().trim(),
      fitting: (row[COLS.fitting] || "").toString().trim(),
      power: num(row[COLS.power]), ncc: row[COLS.ncc], autoClass, classSource,
      loaituyen: (row[COLS.loaituyen] || "").toString().trim(),
    },
  };
}

// ---- So khớp IES ----
export function normKey(s) {
  return String(s || "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Z0-9]/g, "");
}
// các từ khoá model chính
const MODELS = ["MAGNOLIA", "CARINA", "TEMBINC", "TEMBIN", "SIGMA", "LIME", "HELIOS", "HAZEL", "HORUS", "NHB"];

export function modelKeyword(s) {
  const k = normKey(s);
  for (const m of MODELS) if (k.includes(m)) return m;
  return null;
}
/** Lấy công suất (W) từ tên file hoặc ph.inputWatts (làm tròn). */
/** Tên bộ đèn hiển thị (PDF + Excel) = tên file IES do nhà cung cấp đặt, bỏ ".ies" và "_IESNA2002". */
export function luminaireLabel(name) {
  return String(name || "").trim().replace(/\.ies$/i, "").replace(/_IESNA2002$/i, "");
}
export function powerFromName(name) {
  const m = String(name).match(/(\d{2,3})\s*W/i);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Lập chỉ mục IES: [{name, model, power, ph}]. So khớp 1 dòng -> IES tốt nhất.
 * Ưu tiên: cùng model + đúng công suất; rồi cùng model gần công suất nhất.
 */
export function matchIES(meta, iesIndex) {
  const mk = modelKeyword(meta.model) || modelKeyword(meta.fitting);
  const pw = meta.power;
  let cand = iesIndex.filter((e) => e.model && mk && e.model === mk);
  if (cand.length === 0) return { ies: null, reason: "không có IES cùng model " + (mk || "?") };
  if (pw != null) {
    const exact = cand.filter((e) => e.power === pw);
    if (exact.length) return { ies: exact[0], reason: "khớp model+CS" };
    cand = cand.slice().sort((a, b) => Math.abs((a.power ?? 1e9) - pw) - Math.abs((b.power ?? 1e9) - pw));
    return { ies: cand[0], reason: `cùng model, CS gần nhất (${cand[0].power}W vs ${pw}W)` };
  }
  return { ies: cand[0], reason: "cùng model" };
}

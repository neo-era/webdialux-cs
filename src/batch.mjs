// Chạy engine hàng loạt từ dữ liệu Excel + thư viện IES.
import { parseIES } from "./ies.mjs";
import { calcRoad } from "./engine.mjs";
import { rowToGeometry, matchIES, modelKeyword, powerFromName, COLS } from "./mapping.mjs";
import { scoreOptions } from "./scoring.mjs";
import { calcWithTilt } from "./tiltSweep.mjs";
import { effectiveRot } from "./iesOrient.mjs";

/**
 * Tính 1 bộ đèn. Góc nghiêng null → quét 0/5/10/15/20° (tiltSweep); góc xoay null → tự nhận phía chiếu ra đường của file IES (iesOrient).
 * Trả {r, tilt, tiltAuto, tiltWarn, rot, rotAuto, rotWarn}.
 */
function calcBest(ies, input, { MF, q0, rfn }) {
  const ro = effectiveRot(input.rot, ies.ph);
  const x = calcWithTilt((tilt) => calcRoad({ ies: ies.ph, ...input, tilt, rot: ro.rot, MF: input.MF ?? MF, ...(q0 ? { q0 } : {}), ...(rfn ? { rfn } : {}) }), input.tilt ?? null);
  return { r: x.r, tilt: x.tilt, tiltAuto: x.auto, tiltWarn: x.warn, rot: ro.rot, rotAuto: ro.auto, rotWarn: ro.warn, rotIn: input.rot ?? null };
}
const poseOf = (x) => ({ rot: x.rot ?? 0, rotAuto: !!x.rotAuto, rotWarn: x.rotWarn || null, rotIn: x.rotIn ?? null });

/** files: [{name, text}] -> chỉ mục [{name, model, power, manufac, ph}] */
export function buildIesIndex(files) {
  const idx = [];
  for (const f of files) {
    try {
      const ph = parseIES(f.text);
      idx.push({
        name: f.name,
        model: modelKeyword(f.name),
        power: powerFromName(f.name) ?? (ph.inputWatts ? Math.round(ph.inputWatts) : null),
        manufac: ph.manufac || null,
        ph,
      });
    } catch (e) { /* bỏ file IES hỏng */ }
  }
  return idx;
}

/**
 * Tự chọn bộ đèn công suất NHỎ NHẤT vẫn Đạt chuẩn cho 1 hình học.
 * Dò lần lượt theo công suất tăng dần; dừng ở đèn đầu tiên Đạt.
 * Nếu không đèn nào Đạt, trả đèn công suất LỚN NHẤT (gần đạt nhất) để vẫn có số liệu.
 * @returns {ies, r, pass} | null
 */
export function selectLowestPassing(geomInput, iesIndex, { MF = 0.8, rfn, q0 = null, modelFilter = null } = {}) {
  const cands = iesIndex
    .filter((e) => e.power != null && (modelFilter ? e.model === modelFilter : true))
    .slice().sort((a, b) => a.power - b.power);
  if (cands.length === 0) return null;
  let fallback = null;
  for (const c of cands) {
    try {
      const x = calcBest(c, geomInput, { MF, q0, rfn });
      fallback = { ies: c, ...x, pass: x.r.pass }; // đèn công suất lớn nhất đã thử
      if (x.r.pass) return { ies: c, ...x, pass: true };
    } catch (_) { /* bỏ ứng viên lỗi */ }
  }
  return fallback; // không đèn nào Đạt -> đèn lớn nhất (pass=false)
}

/**
 * Chạy từng dòng phương án. Trả mảng kết quả — 1 phần tử / dòng.
 * - Nếu dòng có cột "Loại đèn": khớp IES theo model (+công suất) rồi tính.
 * - Nếu KHÔNG có model: TỰ CHỌN bộ đèn công suất nhỏ nhất vẫn Đạt (dữ liệu chỉ có hình học).
 */
export function runBatch(rows, iesIndex, opts = {}) {
  const { MF = 0.8, rfn, q0 = null } = opts;
  return rows.map((row) => {
    const g = rowToGeometry(row);
    const base = {
      stt: g.meta.stt, tuyen: g.meta.tuyen, model: g.meta.model, power: g.meta.power,
      warnings: g.warnings, autoClass: g.autoClass, classSource: g.classSource, roadClass: g.input.roadClass,
    };
    if (g.input.H == null || g.input.width == null || g.input.spacing == null) {
      return { ...base, status: "thiếu hình học", reason: g.warnings.join("; ") };
    }

    const mk = modelKeyword(g.meta.model) || modelKeyword(g.meta.fitting);
    let chosen = null, note = "";

    if (mk) {
      // Có chỉ định đèn: khớp đúng model (+CS gần nhất)
      const m = matchIES(g.meta, iesIndex);
      if (!m.ies) return { ...base, status: "thiếu IES", reason: m.reason, autoSelect: false };
      try {
        chosen = { ies: m.ies, ...calcBest(m.ies, g.input, { MF, q0, rfn }) }; note = m.reason;
      } catch (e) {
        return { ...base, status: "lỗi tính", reason: String(e.message || e) };
      }
      return emit(base, chosen, { autoSelect: false, note });
    }

    // KHÔNG chỉ định đèn -> tự chọn nhỏ nhất vẫn Đạt
    const sel = selectLowestPassing(g.input, iesIndex, { MF, rfn, q0 });
    if (!sel) return { ...base, status: "thiếu IES", reason: "thư viện IES trống", autoSelect: true };
    note = sel.pass ? "tự chọn: công suất nhỏ nhất vẫn Đạt" : "tự chọn: không đèn nào Đạt — lấy công suất lớn nhất";
    return emit(base, sel, { autoSelect: true, note });
  });
}

function emit(base, chosen, { autoSelect, note }) {
  const r = chosen.r;
  return {
    ...base, status: "ok", autoSelect,
    iesName: chosen.ies.name, iesNote: note,
    chon: chosen.ies.name, power: chosen.ies.power ?? base.power,
    Ltb: r.road.Lav, Uo: r.road.Uo, Ul: r.road.Ul, TI: r.road.TI, SR: r.road.SR,
    En: r.E.avg, pass: r.pass, checks: r.checks, req: r.req, roadClass: r.roadClass,
    tilt: chosen.tilt, tiltAuto: !!chosen.tiltAuto, tiltWarn: chosen.tiltWarn || null, ...poseOf(chosen),
    input: base.input ? { ...base.input, tilt: chosen.tilt, rot: chosen.rot ?? 0 } : undefined,
  };
}

/**
 * ĐA PHƯƠNG ÁN: mỗi tuyến tính TẤT CẢ bộ đèn trong thư viện, chấm điểm & xếp hạng.
 * Trả mỗi tuyến: { base, req, options[] } — options gồm cả đạt/không đạt,
 * phần ĐẠT được chấm điểm (scoreOptions) & xếp hạng, rank 1 = đèn tối ưu (chosen).
 * options[i]: { iesName, model, manufac, power, Ltb,Uo,Ul,TI,SR,En, pass,
 *               d_Ltb..d_SR, tong1, tong2, diemXet, rank, chosen }
 */
export function runBatchRanked(rows, iesIndex, opts = {}) {
  const { MF = 0.8, rfn, q0 = null } = opts;
  const cands = iesIndex.filter((e) => e.power != null);
  return rows.map((row) => {
    const g = rowToGeometry(row);
    const base = {
      stt: g.meta.stt, tuyen: g.meta.tuyen, warnings: g.warnings,
      autoClass: g.autoClass, classSource: g.classSource, roadClass: g.input.roadClass,
      input: g.input, meta: g.meta,
    };
    if (g.input.H == null || g.input.width == null || g.input.spacing == null) {
      return { ...base, status: "thiếu hình học", reason: g.warnings.join("; "), options: [] };
    }
    // file tổng hợp: tuyến có danh sách bộ đèn chỉ định (mỗi bộ 1 dòng, góc nghiêng riêng) -> tính đúng các bộ đó
    const lamps = (row.__lamps || []).filter((l) => l.model != null || l.fitting != null);
    if (lamps.length) return rankLamps(row, lamps, base, iesIndex, { MF, rfn, q0 });
    // nếu dòng CHỈ ĐỊNH model -> chỉ xét các IES cùng model; không thì xét tất cả hãng
    const mk = modelKeyword(g.meta.model) || modelKeyword(g.meta.fitting);
    const pool = mk ? cands.filter((e) => e.model === mk) : cands;
    if (pool.length === 0) return { ...base, status: "thiếu IES", reason: "không có IES phù hợp", options: [] };

    const raw = [];
    let req = null;
    for (const c of pool) {
      try {
        const { r, tilt, tiltAuto, tiltWarn, rot, rotAuto, rotWarn, rotIn } = calcBest(c, g.input, { MF, q0, rfn });
        req = r.req;
        raw.push({
          iesName: c.name, model: c.model, manufac: c.manufac, power: c.power, tilt, tiltAuto, tiltWarn, rot, rotAuto, rotWarn, rotIn,
          Ltb: r.road.Lav, Uo: r.road.Uo, Ul: r.road.Ul, TI: r.road.TI, SR: r.road.SR,
          En: r.E.avg, pass: r.pass,
        });
      } catch (_) { /* bỏ ứng viên lỗi */ }
    }
    if (raw.length === 0) return { ...base, status: "lỗi tính", reason: "không tính được bộ đèn nào", options: [] };

    const options = scoreOptions(raw)
      .sort((a, b) => {
        if (a.pass !== b.pass) return a.pass ? -1 : 1;       // đạt lên trước
        if (a.pass) return (a.rank ?? 1e9) - (b.rank ?? 1e9); // trong nhóm đạt: theo hạng
        return (a.power ?? 1e9) - (b.power ?? 1e9);          // nhóm rớt: theo công suất
      });
    const chosen = options.find((o) => o.chosen) || null;
    const anyPass = options.some((o) => o.pass);
    const input = chosen ? { ...base.input, tilt: chosen.tilt, rot: chosen.rot ?? 0 } : base.input;   // tư thế của bộ đèn được chọn
    return { ...base, input, status: "ok", req, options, chosen, pass: anyPass };
  });
}

/** Tách 1 tuyến (có __lamps) thành các dòng phẳng, mỗi dòng 1 bộ đèn (Fitting/Loại đèn/NCC/Công suất/Góc nghiêng riêng). */
export function lampRows(row) {
  const lamps = (row.__lamps || []).filter((l) => l.model != null || l.fitting != null);
  if (!lamps.length) return [row];
  return lamps.map((l) => ({
    ...row, [COLS.fitting]: l.fitting ?? null, [COLS.model]: l.model ?? null, [COLS.ncc]: l.ncc ?? null,
    [COLS.power]: l.power ?? null, [COLS.tilt]: l.tilt ?? null,   // dòng trống góc → quét, KHÔNG mượn góc dòng khác
    [COLS.rot]: l.rot ?? null,                                     // góc xoay riêng từng dòng đèn; trống → tự nhận hướng IES
    "CCT (K)": l.cct ?? row["CCT (K)"] ?? null, CRI: l.cri ?? row.CRI ?? null,   // màu ánh sáng: dòng đèn trống → theo tuyến
  }));
}

function rankLamps(row, lamps, base, iesIndex, { MF, rfn, q0 }) {
  const raw = [];
  let req = null;
  for (const lr of lampRows(row)) {
    const g = rowToGeometry(lr);
    const lab = { fitting: g.meta.fitting || null, lampModel: g.meta.model || null, ncc: lr[COLS.ncc] ?? null, tilt: g.input.tilt, tiltAuto: false, rotIn: g.input.rot ?? null, power: g.meta.power };   // tiltAuto chỉ đặt khi đã tính được
    const m = matchIES(g.meta, iesIndex);
    if (!m.ies) { raw.push({ ...lab, iesName: null, model: null, pass: false, missing: `thiếu IES: ${m.reason}` }); continue; }
    try {
      const { r, tilt, tiltAuto, tiltWarn, rot, rotAuto, rotWarn, rotIn } = calcBest(m.ies, g.input, { MF, q0, rfn });
      req = r.req;
      raw.push({
        ...lab, tilt, tiltAuto, tiltWarn, rot, rotAuto, rotWarn, rotIn, iesName: m.ies.name, iesNote: m.reason, model: m.ies.model, manufac: m.ies.manufac, power: m.ies.power ?? g.meta.power, specPower: g.meta.power,
        Ltb: r.road.Lav, Uo: r.road.Uo, Ul: r.road.Ul, TI: r.road.TI, SR: r.road.SR, En: r.E.avg, pass: r.pass,
      });
    } catch (e) { raw.push({ ...lab, iesName: m.ies.name, model: m.ies.model, pass: false, missing: `lỗi tính: ${e.message || e}` }); }
  }
  if (!raw.some((x) => !x.missing)) {
    // không bộ đèn chỉ định nào có IES trong thư mục → quét toàn bộ thư mục như tuyến để trống bộ đèn, ghi rõ lý do
    const plain = { ...row }; for (const k of [COLS.model, COLS.fitting, COLS.power, COLS.ncc, COLS.tilt]) delete plain[k];   // quét cả thư viện lẫn góc
    const r = runBatchRanked([plain], iesIndex, { MF, rfn, q0 })[0];
    const why = `bộ đèn chỉ định không có IES (${raw.map((x) => x.lampModel || x.fitting).join(", ")}) — app quét toàn bộ thư mục IES`;
    return { ...r, warnings: [...(r.warnings || []), why], specified: false, fallback: why };
  }
  const options = scoreOptions(raw).sort((a, b) => {
    if (a.pass !== b.pass) return a.pass ? -1 : 1;
    if (a.pass) return (a.rank ?? 1e9) - (b.rank ?? 1e9);
    if (!!a.missing !== !!b.missing) return a.missing ? 1 : -1;      // đèn tính được trước đèn thiếu IES
    return (a.power ?? 1e9) - (b.power ?? 1e9);
  });
  const chosen = options.find((o) => o.chosen) || null;
  const input = chosen && chosen.tilt != null ? { ...base.input, tilt: chosen.tilt, rot: chosen.rot ?? 0 } : base.input;   // tư thế của bộ đèn được chọn
  return { ...base, input, status: "ok", req, options, chosen, pass: !!chosen, specified: true };
}

/** Tự dò theo tuyến (gộp theo STT) — giữ tương thích CLI cũ. */
export function autoFind(rows, iesIndex, opts = {}) {
  const { MF = 0.8, rfn, q0 = null } = opts;
  const roads = [];
  let cur = null;
  for (const row of rows) {
    const g = rowToGeometry(row);
    if (g.meta.stt != null && g.meta.stt !== "") { cur = { stt: g.meta.stt, tuyen: g.meta.tuyen, g }; roads.push(cur); }
  }
  return roads.map((rd) => {
    const g = rd.g;
    if (g.input.H == null || g.input.width == null || g.input.spacing == null)
      return { stt: rd.stt, tuyen: rd.tuyen, status: "thiếu hình học" };
    const mk = modelKeyword(g.meta.model) || null;
    const sel = selectLowestPassing(g.input, iesIndex, { MF, rfn, q0, modelFilter: mk });
    if (!sel) return { stt: rd.stt, tuyen: rd.tuyen, status: "không có đèn Đạt" };
    const r = sel.r;
    return {
      stt: rd.stt, tuyen: rd.tuyen, status: "ok", chon: sel.ies.name, power: sel.ies.power, tilt: sel.tilt, tiltAuto: sel.tiltAuto, rot: sel.rot, rotAuto: sel.rotAuto,
      roadClass: g.input.roadClass, autoClass: g.autoClass,
      Ltb: r.road.Lav, Uo: r.road.Uo, Ul: r.road.Ul, TI: r.road.TI, SR: r.road.SR, pass: r.pass,
    };
  });
}

/**
 * Chạy runBatch/runBatchRanked theo lô `chunk` dòng, nhả luồng giữa các lô để trình duyệt vẽ
 * trạng thái "Đang chạy n/m" (chạy 1 lượt thì giao diện đứng hình tới khi xong).
 * Mỗi dòng tính độc lập nên ghép các lô cho kết quả y hệt chạy 1 lượt.
 */
export async function runChunked(fn, rows, iesIndex, opts = {}, { chunk = 25, onProgress } = {}) {
  const out = [];
  for (let i = 0; i < rows.length; i += chunk) {
    out.push(...fn(rows.slice(i, i + chunk), iesIndex, opts));
    if (onProgress) await onProgress(out.length, rows.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

// token chữ+số ≥ 3 ký tự để so tên file IES với chữ Fitting/Loại đèn của dòng (vd STR16C, PD24A)
const tokens = (s) => (normKeyLoose(s).match(/[A-Z0-9]{3,}/g) || []);
function normKeyLoose(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); }

/**
 * Bộ đèn dùng cho báo cáo PDF + mục lục của 1 tuyến (một nguồn duy nhất để hai nơi luôn khớp).
 * - có đèn được chọn (Đạt) → đèn đó; Từng phương án → đèn đã tính (res.iesName)
 * - Đa phương án mà không đèn nào Đạt → đèn ĐÚNG như dòng chỉ định: cùng công suất, không có thì gần nhất;
 *   dòng không ghi công suất → công suất lớn nhất đã thử. (Trước đây lấy options[0] = đèn NHỎ nhất.)
 * - nhiều file cùng công suất → ưu tiên file khớp nhiều token với Fitting/Loại đèn của dòng.
 * Trả { e, note } (note = cảnh báo khi công suất khác dòng ghi) hoặc null khi tuyến không có đèn để in.
 */
export function pickReportIes(res, meta = {}, iesIndex = []) {
  if (!res || res.status !== "ok") return null;
  const byName = new Map(iesIndex.map((x) => [x.name, x]));
  const want = meta.power ?? null;
  const W = (p) => `${p} W`;
  let e = null, how = "";
  if (res.chosen) { e = byName.get(res.chosen.iesName); how = "chosen"; }
  else if (res.iesName) { e = byName.get(res.iesName); how = "row"; }
  else {
    const tried = (res.options || []).map((o) => byName.get(o.iesName)).filter((x) => x && x.power != null);
    if (tried.length === 0) return null;
    const tk = new Set([...tokens(meta.fitting), ...tokens(meta.model)]);
    const fit = (x) => tokens(x.name).filter((t) => tk.has(t)).length;
    const dist = (x) => (want == null ? -x.power : Math.abs(x.power - want)); // không ghi CS → lớn nhất trước
    e = tried.slice().sort((a, b) => dist(a) - dist(b) || fit(b) - fit(a))[0];
    how = "row";
  }
  if (!e) return null;
  let note = "";
  if (want != null && e.power !== want) {
    note = how === "chosen"
      ? `Dữ liệu tuyến ghi ${W(want)} — app chọn ${W(e.power)} (công suất nhỏ nhất vẫn Đạt).`
      : `Dữ liệu tuyến ghi ${W(want)} — thư mục IES không có, dùng ${W(e.power)} (gần nhất).`;
  }
  return { e, note };
}

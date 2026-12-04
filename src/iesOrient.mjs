// Tự nhận phía chiếu ra lòng đường của file IES (trắc quang loại C).
// Quy ước nội bộ của app: phía lòng đường = mặt phẳng C0 (C tăng về phía dọc đường +X).
// rot = góc C (trong dữ liệu IES) của phía lòng đường; "IES đã xoay sẵn r" nghĩa là I'(C) = I(C + r).
// Cách nhận: so quang thông 4 nửa không gian (γ 0–90°) quanh r ∈ {0, 90, 180, 270}; chọn nửa lớn nhất.
import { makeIntensity } from "./ies.mjs";

export const ORIENT_RATIO = 1.3;   // nửa phía đường / nửa đối diện tối thiểu để coi là đèn chiếu lệch một phía
export const ORIENT_MARGIN = 1.1;  // nửa tốt nhất / nửa tốt nhì tối thiểu (dưới mức này = vùng xám, không tự xoay)
const cache = new WeakMap();
const norm = (a) => ((a % 360) + 360) % 360;

/** Quang thông (tương đối) theo 4 nửa không gian hướng 0/90/180/270 trong bán cầu dưới. */
export function halfFluxes(ph) {
  const I = makeIntensity(ph), DEG = Math.PI / 180, dg = 2, dc = 5, F = [0, 0, 0, 0];
  for (let g = dg / 2; g < 90; g += dg) {
    const w = Math.sin(g * DEG);
    for (let c = dc / 2; c < 360; c += dc) {
      const v = Math.max(0, I(c, g)) * w;
      for (let k = 0; k < 4; k++) { const d = Math.abs(((c - 90 * k + 540) % 360) - 180); if (d < 90) F[k] += v; }
    }
  }
  return F;
}

/**
 * {rot, status, ratio, margin, F}: status = "ok" (hướng rõ), "xam" (không chắc — không tự xoay), "doixung" (đối xứng tròn/không lệch),
 * "khong-ho-tro" (loại trắc quang A/B). rot = 0 trừ khi status "ok".
 */
export function orientIES(ph) {
  if (!ph) return { rot: 0, status: "khong-ho-tro" };
  if (cache.has(ph)) return cache.get(ph);
  let out;
  if (ph.photometricType && ph.photometricType !== 1) out = { rot: 0, status: "khong-ho-tro" };
  else {
    const F = halfFluxes(ph);
    const order = [0, 1, 2, 3].sort((a, b) => F[b] - F[a]);
    const best = order[0], opp = (best + 2) % 4;
    const ratio = F[opp] > 0 ? F[best] / F[opp] : Infinity, margin = F[order[1]] > 0 ? F[best] / F[order[1]] : Infinity;
    if (ratio < ORIENT_RATIO) out = { rot: 0, status: "doixung", ratio, margin, F };
    else if (margin < ORIENT_MARGIN) out = { rot: 0, status: "xam", ratio, margin, F, guess: best * 90 };
    else out = { rot: best * 90, status: "ok", ratio, margin, F };
  }
  cache.set(ph, out);
  return out;
}

/**
 * Góc xoay dùng để tính: ô có số → số đó (quy về 0–360); ô trống → hướng tự nhận của IES.
 * Trả {rot, auto, warn}.
 */
export function effectiveRot(inputRot, ph) {
  const o = orientIES(ph);
  if (inputRot != null && isFinite(inputRot)) {
    const r = norm(inputRot);
    const warn = o.status === "ok" && o.rot !== r ? (r === 0 ? `file IES có phía chiếu ra đường ở C${o.rot} nhưng ô Góc xoay = 0 — đèn có thể đang quay sai hướng` : `ô Góc xoay = ${r}° khác hướng chiếu ra đường tự nhận của file IES (C${o.rot}) — kiểm tra lại`) : null;
    return { rot: r, auto: false, warn };
  }
  if (o.status === "ok") return { rot: o.rot, auto: o.rot !== 0, warn: o.rot !== 0 ? `app tự xoay ${o.rot}° — file IES có phía chiếu ra đường ở C${o.rot} (khác quy ước C0); kiểm tra lại hướng đèn` : null };
  if (o.status === "xam") return { rot: 0, auto: false, warn: `không xác định chắc phía chiếu ra đường của file IES (gần C${o.guess}) — nhập Góc xoay bộ đèn để chắc chắn` };
  if (o.status === "khong-ho-tro") return { rot: 0, auto: false, warn: "file IES không phải trắc quang loại C — không tự nhận hướng" };
  return { rot: 0, auto: false, warn: null };
}

// v4.3 — Giao diện "Nhập tuyến trên app" (phương án A: khung trượt). Lõi kiểm tra/chuyển đổi ở manualRoute.mjs.
// An toàn: mọi chuỗi người dùng chỉ đi qua textContent / setAttribute (không innerHTML với dữ liệu).
import {
  FIELDS, GROUPS, ARRANGEMENTS, emptyRoute, validateRoute, previewGeometry, loadRoutes, saveRoutes,
  runnableRows, routesToRows, rowToRoute, parseNum, STORE_KEY,
} from "./manualRoute.mjs";

const CSS = `
.rf-ov{position:fixed;inset:0;z-index:60;background:rgba(10,16,24,.45);display:flex;justify-content:flex-end}
.rf{position:relative;background:var(--bg);color:var(--fg);width:min(600px,100%);height:var(--rf-h,100dvh);display:flex;flex-direction:column;box-shadow:-12px 0 40px rgba(0,0,0,.25);
  padding-top:env(safe-area-inset-top);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}
.rf-h{display:flex;align-items:center;gap:8px;height:48px;padding:0 6px 0 14px;border-bottom:1px solid var(--line);background:var(--surface);flex:none}
.rf-h h2{font-size:15.5px;margin:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rf-ic{width:44px;height:44px;min-width:44px;justify-content:center;padding:0;font-size:17px;border-color:transparent;background:none}
.rf-main{flex:1;min-height:0;display:flex;flex-direction:column}
.rf-pv{flex:none;background:var(--surface);border-bottom:1px solid var(--line);padding:6px 14px 4px}
.rf-pv svg{display:block;width:100%;height:auto;max-height:96px}
.rf-cap{display:flex;justify-content:space-between;gap:2px 10px;flex-wrap:wrap;font-size:12.5px;color:var(--muted)}
@media (max-width:480px){.rf-cap>span:first-child{display:none}.rf-pv svg{max-height:92px}}
.rf-cls{font-weight:700;color:var(--accent)} .rf-guess{color:var(--warn);font-weight:700}
.rf-def{font-size:12px;color:var(--muted);margin:0 0 10px;line-height:1.4;border-left:4px solid var(--line);padding:0 10px;border-radius:8px;background:var(--surface)}
.rf-def[open]{padding-bottom:8px}
.rf-side{display:none}
.rf-notes{display:flex;flex-wrap:wrap;gap:0 8px}
.rf-notes>details{flex:1 1 150px;min-width:0}
.rf-notes>details[open]{flex-basis:100%}
.rf-def b{font-weight:600;color:var(--muted)}
.rf-body{flex:1;min-height:0;overflow:auto;padding:12px 14px 16px;overscroll-behavior:contain}
.rf-sum{width:100%;margin-bottom:10px;font-size:13px}
.rf-sum td,.rf-sum th{padding:6px 8px;text-align:left}
.rf-sumw{max-height:212px;overflow:auto}
.rf-sum tr.on td{background:var(--surface-2);font-weight:600}
.rf-sum tbody tr{cursor:pointer}
.rf-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-bottom:8px;scrollbar-width:thin}
.rf-chip{flex:none;min-height:44px;border-radius:999px;padding:8px 14px;font-size:13.5px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block}
.rf-chip.on{border-color:var(--accent);background:var(--surface-2);font-weight:600}
.rf-chip.bad::after{content:" ⚠";color:var(--fail)}
.rf fieldset{border:1px solid var(--line);border-radius:12px;background:var(--surface);margin:0 0 12px;padding:8px 12px 12px;min-width:0}
.rf legend{font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);padding:0 6px}
.rf-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
.rf-f{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:var(--muted);min-width:0}
.rf-f.full{grid-column:1/-1}
.rf-f>span:first-child{color:var(--fg);font-weight:500}
.rf-f .req::after{content:" *";color:var(--fail)}
.rf-u{position:relative}
.rf-f input,.rf-f select{width:100%;min-height:44px;font:16px var(--sans);color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.rf-u input{padding-right:36px} .rf-u b{position:absolute;right:10px;top:50%;transform:translateY(-50%);font-weight:500;color:var(--muted);font-size:13px;pointer-events:none}
.rf-f input:focus,.rf-f select:focus{outline:2px solid var(--accent);outline-offset:1px}
.rf-hint{font-size:11.5px;color:var(--muted);line-height:1.35}
.rf-f.err input{border-color:var(--fail);border-width:2px}
.rf-e{font-size:12px;color:var(--fail);font-weight:600}
.rf-e::before{content:"⛔ "}
.rf-w{background:var(--warn-bg);color:var(--fg);border-left:4px solid var(--warn);border-radius:8px;padding:0 10px;font-size:12.5px;margin:0 0 10px}
.rf-w[open]{padding-bottom:8px}
.rf-w ul{margin:4px 0 0;padding-left:18px} .rf-w b{color:var(--warn)}
.rf details>summary{cursor:pointer;font-weight:600;font-size:13.5px;min-height:44px;display:flex;align-items:center;list-style:none}
.rf details>summary::before{content:"▸ ";margin-right:4px} .rf details[open]>summary::before{content:"▾ "}
.rf-ft{flex:none;display:flex;gap:8px;align-items:center;padding:6px 10px calc(6px + env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--surface);min-height:56px}
.rf-ft .grow{flex:1}
.rf-ft button{min-height:44px;white-space:nowrap}
.rf-more{position:relative}
.rf-menu{position:absolute;left:0;bottom:calc(100% + 6px);min-width:240px;background:var(--surface);border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden;z-index:2}
.rf-menu button{border:none;border-bottom:1px solid var(--line);border-radius:0;min-height:44px;justify-content:flex-start;background:none}
.rf-menu button:last-child{border-bottom:none}
.rf-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(66px + env(safe-area-inset-bottom));background:var(--fg);color:var(--bg);border-radius:10px;padding:8px 8px 8px 14px;font-size:13px;display:flex;gap:10px;align-items:center;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:92%}
.rf-toast button{min-height:36px;background:none;color:var(--bg);border-color:var(--bg)}
.rf-empty{color:var(--muted);font-size:13px;padding:8px 0}
.rf-lbl{font-size:14px;fill:var(--muted)}
@media (max-width:399px),(max-height:700px){.rf-f .rf-hint{display:none}.rf-f:focus-within .rf-hint{display:block}}
@media (max-width:399px){.rf-g{grid-template-columns:minmax(0,1fr)}}
@media (orientation:landscape) and (max-height:480px){
  .rf{width:100%}
  .rf-main{flex-direction:row}
  .rf-pv{width:40%;border-bottom:none;border-right:1px solid var(--line);overflow:auto}
  .rf-pv svg{max-height:none}
  .rf-side{display:block;margin-top:8px}
  .rf-body{padding-top:8px}
  .rf-chips{margin-bottom:6px}
}
@media (min-width:1024px){.rf{width:640px}}
@media (prefers-reduced-motion:no-preference){.rf{animation:rfIn .18s ease-out}@keyframes rfIn{from{transform:translateX(24px);opacity:.6}}}
`;

const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs = {}, ...kids) {
  const el = tag.startsWith("svg:") ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
const fmt = (x) => String(Math.round(x * 100) / 100).replace(".", ",");
const FMAP = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

/**
 * api: { isBusy(), useRows(rows, name) → Promise, getFileRows() → rows|null, saveXlsx(buf,name), ExcelJS, buildTemplate(ExcelJS,{rows}),
 *        iesModels() → string[], q0() → number, status(msg, bad) }
 */
export function openRouteForm(api, { focus } = {}) {
  if (!document.getElementById("rfCss")) document.head.append(h("style", { id: "rfCss", text: CSS }));
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  let routes = loadRoutes(store);
  let cur = 0, menuOpen = false, saveWarned = false, pvTimer = 0;
  if (!routes.length) routes = [emptyRoute()];
  const prevFocus = document.activeElement;

  const persist = () => {
    const ok = saveRoutes(store, routes);
    if (!ok && !saveWarned) { saveWarned = true; toast("⚠ Trình duyệt không cho lưu trên máy (chế độ riêng tư hoặc đầy bộ nhớ) — hãy Tải Excel dữ liệu để giữ lại."); }
  };

  // ---------- khung ----------
  const ov = h("div", { class: "rf-ov", onclick: (e) => { if (e.target === ov) close(); } });
  const dlg = h("div", { class: "rf", role: "dialog", "aria-modal": "true", "aria-labelledby": "rfTitle" });
  const title = h("h2", { id: "rfTitle", text: "Nhập tuyến đường" });
  const btnClose = h("button", { class: "rf-ic", "aria-label": "Đóng khung nhập tuyến", title: "Đóng (Esc)", text: "✕", onclick: () => close() });
  dlg.append(h("div", { class: "rf-h" }, title, btnClose));

  const svg = h("svg:svg", { viewBox: "0 0 360 122", role: "img", "aria-label": "Mặt cắt ngang xem trước" });
  const capL = h("span", { text: "Xem trước mặt cắt" });
  const capR = h("span", { "aria-live": "polite" });
  const defs = h("details", { class: "rf-def" });
  const side = h("div", { class: "rf-side" });
  const notes = h("div", { class: "rf-notes" });   // màn ngang: chip + cảnh báo + mặc định nằm cột trái dưới mặt cắt
  const land = window.matchMedia("(orientation: landscape) and (max-height: 480px)");
  const roomy = () => window.innerHeight >= 700;
  const pv = h("div", { class: "rf-pv" }, h("div", { class: "rf-cap" }, capL, capR), svg, side);
  const body = h("div", { class: "rf-body" });
  dlg.append(h("div", { class: "rf-main" }, pv, body));

  const runBtn = h("button", { class: "primary", onclick: () => use() });
  const saveBtn = h("button", { text: "Lưu tuyến", title: "Lưu tuyến đang mở (Enter)", onclick: () => saveCur() });
  const menu = h("div", { class: "rf-menu", role: "menu", hidden: true });
  const moreBtn = h("button", { "aria-haspopup": "true", "aria-label": "Thêm thao tác", text: "⋯", class: "rf-ic", style: "border-color:var(--line)",
    onclick: () => { menuOpen = !menuOpen; menu.hidden = !menuOpen; if (menuOpen) menu.querySelector("button")?.focus(); } });
  const mi = (t, fn, dis) => h("button", { role: "menuitem", text: t, disabled: dis || null, onclick: () => { menuOpen = false; menu.hidden = true; fn(); } });
  const fileRows = api.getFileRows?.();
  menu.append(
    mi("⧉ Nhân bản tuyến này", () => dup()),
    mi("🗑 Xoá tuyến này", () => del()),
    mi("⬇ Tải Excel dữ liệu", () => exportXlsx()),
    mi(fileRows ? `📄 Lấy ${fileRows.length} tuyến từ file đang mở` : "📄 Lấy tuyến từ file (chưa mở file Excel phẳng)", () => fromFile(), !fileRows),
    mi("🧹 Xoá toàn bộ dữ liệu nhập tay", () => clearAll()),
  );
  dlg.append(h("div", { class: "rf-ft" }, h("div", { class: "rf-more" }, moreBtn, menu), h("span", { class: "grow" }), saveBtn, runBtn));
  ov.append(dlg);
  document.body.append(ov);
  document.body.style.overflow = "hidden";

  // ---------- bàn phím ảo: co khung theo visualViewport để thanh nút không che ô đang gõ ----------
  const vv = window.visualViewport;
  // iOS Safari: khi bàn phím bật, trang bị cuộn (visualViewport.offsetTop > 0) → khung fixed bị lệch, đầu khung trôi khỏi màn,
  // thanh nút nằm giữa màn (lỗi thấy trên iPhone 12-12-2026). Ghim khung đúng vào vùng nhìn thấy: top = offsetTop, cao = height.
  const fit = () => {
    if (!vv) return;
    const h = Math.round(vv.height), t = Math.max(0, Math.round(vv.offsetTop));
    ov.style.top = t + "px"; ov.style.bottom = "auto"; ov.style.height = h + "px";
    dlg.style.setProperty("--rf-h", h + "px");
    const a = document.activeElement;
    if (a && dlg.contains(a) && /INPUT|SELECT/.test(a.tagName)) requestAnimationFrame(() => a.scrollIntoView({ block: "center" }));
  };
  vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit); fit();
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); if (menuOpen) { menuOpen = false; menu.hidden = true; moreBtn.focus(); } else close(); }
    else if (e.key === "Tab") {   // giữ focus trong khung
      const f = [...dlg.querySelectorAll("button,input,select,summary,[tabindex]")].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener("keydown", onKey);
  const onLand = () => render();
  land.addEventListener("change", onLand);
  defs.addEventListener("toggle", () => { defs.dataset.touched = "1"; });
  const onStorage = (e) => { if (e.key === STORE_KEY) { routes = loadRoutes(store); if (!routes.length) routes = [emptyRoute()]; cur = Math.min(cur, routes.length - 1); render(); } };
  window.addEventListener("storage", onStorage);

  function close() {
    document.removeEventListener("keydown", onKey); window.removeEventListener("storage", onStorage); land.removeEventListener("change", onLand); vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit);
    persist(); ov.remove(); document.body.style.overflow = ""; prevFocus?.focus?.();
  }
  let toastEl = null, toastT = 0;
  function toast(msg, action) {
    toastEl?.remove(); clearTimeout(toastT);
    toastEl = h("div", { class: "rf-toast", role: "status" }, h("span", { text: msg }), action ? h("button", { text: action.label, onclick: () => { action.fn(); toastEl?.remove(); } }) : null);
    dlg.append(toastEl); toastT = setTimeout(() => toastEl?.remove(), action ? 5000 : 3500);
  }

  // ---------- thao tác ----------
  function busy() { if (api.isBusy?.()) { toast("Đang chạy mô phỏng — chờ xong rồi thao tác."); return true; } return false; }
  function newRoute() {
    const p = routes[cur] || {};
    const r = emptyRoute();
    for (const k of ["H", "spacing", "arrangement", "vuon", "setback", "sidewalk", "loaituyen"]) r[k] = p[k] ?? r[k];   // tuyến cùng khu vực hay giống nhau
    routes.push(r); cur = routes.length - 1; persist(); render(true);
  }
  function dup() { const c = { ...routes[cur], tuyen: (routes[cur].tuyen || "Tuyến") + " (bản sao)" }; routes.splice(cur + 1, 0, c); cur++; persist(); render(true); }
  function del() {
    const gone = routes[cur], at = cur;
    routes.splice(cur, 1); const autoBlank = !routes.length; if (autoBlank) routes = [emptyRoute()]; cur = Math.min(cur, routes.length - 1); persist(); render();
    toast(`Đã xoá "${gone.tuyen || "tuyến"}"`, { label: "Hoàn tác", fn: () => { if (autoBlank && routes.length === 1) routes = [gone]; else routes.splice(at, 0, gone); cur = Math.min(at, routes.length - 1); persist(); render(); } });
  }
  function clearAll() {
    if (!confirm("Xoá toàn bộ các tuyến đã nhập tay trên máy này?")) return;
    const old = routes; routes = [emptyRoute()]; cur = 0; persist(); render();
    toast("Đã xoá toàn bộ dữ liệu nhập tay", { label: "Hoàn tác", fn: () => { routes = old; cur = 0; persist(); render(); } });
  }
  function fromFile() {
    if (busy()) return;
    const rows = api.getFileRows?.(); if (!rows?.length) return;
    const add = rows.map(rowToRoute).filter((r) => String(r.tuyen || "").trim() || r.H || r.width);
    if (!add.length) { toast("Không có tuyến nào đọc được từ file (kiểm tra tên cột theo file mẫu DU LIEU TUYEN)."); return; }
    const blankOnly = routes.length === 1 && !Object.entries(routes[0]).some(([k, v]) => v && !["arrangement", "dpc"].includes(k));
    routes = blankOnly ? add : routes.concat(add); cur = blankOnly ? 0 : routes.length - add.length; persist(); render();
    toast(`Đã lấy ${add.length} tuyến từ file đang mở (chỉ các cột của file mẫu).`);
  }
  async function exportXlsx() {
    const rows = routesToRows(routes.filter((r) => Object.values(r).some((v) => String(v).trim())));
    if (!rows.length) { toast("Chưa có tuyến nào để tải."); return; }
    try {
      let buf;
      if (api.ExcelJS && api.buildTemplate) buf = await (await api.buildTemplate(api.ExcelJS, { rows })).xlsx.writeBuffer();
      else buf = api.sheetBuffer(rows);
      await api.saveXlsx(buf, api.fileName("DuLieu"));
      toast("Đã tạo file Excel dữ liệu (đúng file mẫu DU LIEU TUYEN).");
    } catch (e) { toast("Lỗi tạo Excel: " + e.message); }
  }
  function saveCur() {
    const v = validateRoute(routes[cur]); persist(); render();
    if (!v.ok) { const k = FIELDS.find((f) => v.errors[f.key])?.key; const el = body.querySelector(`[data-key="${k}"]`); if (el) { el.closest("details")?.setAttribute("open", ""); el.focus(); } toast(`Còn ${Object.keys(v.errors).length} ô lỗi — tuyến chưa dùng để chạy được.`); return false; }
    toast(`Đã lưu "${routes[cur].tuyen}"${v.warnings.length ? ` · ${v.warnings.length} cảnh báo` : ""}.`);
    return true;
  }
  async function use() {
    if (busy()) return;
    const { rows, skipped } = runnableRows(routes);
    if (!rows.length) { saveCur(); return; }
    persist();
    try {
      await api.useRows(rows, skipped);
      close();
    } catch (e) { toast("Lỗi: " + e.message); }
  }

  // ---------- vẽ ----------
  function field(f, r, v) {
    const id = "rf_" + f.key, err = v.errors[f.key];
    const hintId = f.help ? id + "_h" : null, errId = err ? id + "_e" : null;
    const desc = [errId, hintId].filter(Boolean).join(" ") || null;
    let input;
    if (f.type === "select") {
      input = h("select", { id, "data-key": f.key, "aria-describedby": desc });
      for (const o of f.options) input.append(h("option", { value: o, text: o || (f.key === "roadClass" ? "(tự động)" : f.key === "loaituyen" ? "(không chọn)" : "—"), selected: (r[f.key] || "") === o || null }));
      if (r[f.key] && !f.options.includes(r[f.key])) input.append(h("option", { value: r[f.key], text: r[f.key], selected: true }));
    } else {
      const isNum = f.type === "num" || f.type === "int";
      input = h("input", { id, "data-key": f.key, type: "text", value: r[f.key] ?? "", autocomplete: "off", "aria-describedby": desc,
        "aria-invalid": err ? "true" : null, "aria-required": f.req ? "true" : null, inputmode: isNum ? (f.type === "int" ? "numeric" : "decimal") : null,
        enterkeyhint: "done", placeholder: f.ph || (f.key === "tilt" || f.key === "rot" ? "tự động" : null), spellcheck: isNum ? "false" : null,
        list: f.key === "model" ? "rfModels" : null, maxlength: 200 });
    }
    input.addEventListener("input", () => onEdit(f.key, input.value));
    input.addEventListener("change", () => onEdit(f.key, input.value, true));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input.tagName === "INPUT") { e.preventDefault(); saveCur(); } });
    const wrap = h("label", { class: `rf-f${err ? " err" : ""}${f.key === "tuyen" || f.key === "fitting" ? " full" : ""}`, for: id },
      h("span", { class: f.req ? "req" : null, text: f.label }),
      f.unit ? h("span", { class: "rf-u" }, input, h("b", { "aria-hidden": "true", text: f.unit })) : input,
      err ? h("span", { class: "rf-e", id: errId, text: err }) : null,
      f.help ? h("span", { class: "rf-hint", id: hintId, text: f.help }) : null);
    return wrap;
  }

  function onEdit(key, val, commit) {
    routes[cur][key] = val;
    clearTimeout(pvTimer); pvTimer = setTimeout(() => { drawPreview(); refreshChrome(); if (commit) persist(); }, 150);
    if (!commit) clearTimeout(onEdit.t), (onEdit.t = setTimeout(persist, 600));
    // lỗi của ô: cập nhật ngay tại chỗ (không vẽ lại cả form để giữ con trỏ)
    const v = validateRoute(routes[cur]);
    for (const f of FIELDS) {
      const el = body.querySelector(`[data-key="${f.key}"]`); if (!el) continue;
      const box = el.closest(".rf-f"), err = v.errors[f.key], old = box.querySelector(".rf-e");
      box.classList.toggle("err", !!err);
      if (err) { el.setAttribute("aria-invalid", "true"); if (old) old.textContent = err; else { const e = h("span", { class: "rf-e", id: el.id + "_e", text: err }); (box.querySelector(".rf-hint") || null) ? box.insertBefore(e, box.querySelector(".rf-hint")) : box.append(e); el.setAttribute("aria-describedby", [el.id + "_e", f.help ? el.id + "_h" : null].filter(Boolean).join(" ")); } }
      else { el.removeAttribute("aria-invalid"); old?.remove(); f.help ? el.setAttribute("aria-describedby", el.id + "_h") : el.removeAttribute("aria-describedby"); }
    }
    drawWarn(v);
  }

  let warnBox = null;
  function drawWarn(v) {
    const was = warnBox?.open ?? roomy();
    const nb = v.warnings.length ? h("details", { class: "rf-w", role: "note", open: was || null }, h("summary", { title: "Cảnh báo — vẫn tính được" }, h("b", { text: `⚠ ${v.warnings.length} cảnh báo` })), h("ul", {}, v.warnings.map((w) => h("li", { text: w })))) : h("div", { hidden: true });
    if (warnBox?.isConnected) warnBox.replaceWith(nb); warnBox = nb;
  }

  function refreshChrome() {
    const vs = routes.map(validateRoute), nOk = vs.filter((x) => x.ok).length;
    runBtn.textContent = nOk ? `▶ Dùng ${nOk} tuyến` : "▶ Dùng để chạy";
    runBtn.setAttribute("aria-label", nOk ? `Dùng ${nOk} tuyến hợp lệ để chạy mô phỏng` : "Chưa có tuyến hợp lệ để chạy");
    runBtn.disabled = !nOk || null;
    runBtn.title = nOk < routes.length ? `${routes.length - nOk} tuyến còn lỗi sẽ không đưa vào chạy` : "";
    title.textContent = `Nhập tuyến đường · ${cur + 1}/${routes.length}`;
    dlg.querySelectorAll(".rf-chip[data-i]").forEach((c) => { const i = +c.dataset.i; c.classList.toggle("bad", !vs[i].ok); c.textContent = `${i + 1} · ${routes[i].tuyen || "(chưa đặt tên)"}`; c.setAttribute("aria-label", `${c.textContent}${vs[i].ok ? "" : " — còn lỗi"}`); });
    const sum = body.querySelector(".rf-sum tbody");
    if (sum) [...sum.rows].forEach((tr, i) => { const r = routes[i], v = vs[i]; if (!r) return; const t = [r.tuyen || "(chưa đặt tên)", r.width, r.spacing, r.H, v.roadClass + (v.classGuess ? " ?" : ""), v.ok ? "✓" : "⚠ lỗi"]; [...tr.cells].forEach((td, j) => (td.textContent = t[j] ?? "")); });
  }

  function render(focusName) {
    if (toastEl && !toastEl.querySelector('button')) toastEl.remove();
    body.replaceChildren();
    const vs = routes.map(validateRoute), v = vs[cur], r = routes[cur];
    if (window.matchMedia("(min-width:1024px)").matches && routes.length > 1) {
      const tb = h("tbody");
      routes.forEach((x, i) => tb.append(h("tr", { class: i === cur ? "on" : null, onclick: () => { cur = i; render(); } }, ...Array.from({ length: 6 }, () => h("td")))));
      body.append(h("div", { class: "tablewrap rf-sumw", style: "margin-bottom:10px" }, h("table", { class: "rf-sum" }, h("thead", {}, h("tr", {}, ...["Tuyến", "W", "S", "H", "Cấp", "Trạng thái"].map((t) => h("th", { text: t })))), tb)));
    }
    const chips = h("div", { class: "rf-chips", role: "tablist", "aria-label": "Các tuyến đã nhập" });
    routes.forEach((x, i) => chips.append(h("button", { class: "rf-chip" + (i === cur ? " on" : ""), role: "tab", "aria-selected": String(i === cur), "data-i": i, onclick: () => { cur = i; render(); } })));
    chips.append(h("button", { class: "rf-chip", text: "＋ Tuyến mới", onclick: () => newRoute() }));
    warnBox = null; drawWarn(v);
    side.replaceChildren();
    notes.replaceChildren(warnBox, defs);
    (land.matches ? side : body).append(chips, notes);
    if (roomy() && !defs.dataset.touched) defs.open = true;
    for (const g of GROUPS) {
      const fs = FIELDS.filter((f) => f.group === g.key);
      const grid = h("div", { class: "rf-g" }, fs.map((f) => field(f, r, v)));
      if (g.key === "adv") body.append(h("fieldset", {}, h("details", { open: fs.some((f) => v.errors[f.key] || r[f.key]) || null }, h("summary", { text: "Nâng cao: góc xoay, số đèn/vị trí, MF, CCT, CRI, chiều dài…" }), grid)));
      else body.append(h("fieldset", {}, h("legend", { text: g.label }), g.key === "lum" ? h("div", { class: "rf-hint", style: "margin-bottom:8px", text: "Để trống cả nhóm → app tự chọn bộ đèn công suất nhỏ nhất vẫn Đạt trong thư mục IES." }) : null, grid));
    }
    const models = api.iesModels?.() || [];
    if (models.length) body.append(h("datalist", { id: "rfModels" }, models.map((m) => h("option", { value: m }))));
    drawPreview(); refreshChrome();
    if (focusName) body.querySelector('[data-key="tuyen"]')?.focus();
    const chipOn = chips.querySelector(".on"); chipOn?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    body.querySelector(".rf-sum tr.on")?.scrollIntoView?.({ block: "nearest" });
  }

  function drawPreview() {
    const r = routes[cur], v = validateRoute(r), p = previewGeometry(r);
    capR.replaceChildren(...[h("span", { text: "Cấp app dùng: " }), h("span", { class: "rf-cls", text: v.roadClass || "—" }),
      h("span", { text: ` · ${v.classSource === "cột" ? "nhập trực tiếp" : "theo " + v.classSource}` }),
      v.classGuess ? h("span", { class: "rf-guess", text: " · TẠM ĐOÁN – chưa xác nhận" }) : null,
      h("span", { text: ` · q0 ${String(api.q0?.() ?? 0.08).replace(".", ",")}` })].filter(Boolean));
    defs.hidden = !v.defaults.length;
    defs.replaceChildren(h("summary", { title: "Giá trị app tự gán cho các ô để trống" }, h("b", { text: `ⓘ ${v.defaults.length} mặc định/tự đoán` })), h("div", { text: v.defaults.join(" · ") }));
    svg.replaceChildren();
    const lbl = (x, y, t, a = "middle") => h("svg:text", { x, y, "text-anchor": a, class: "rf-lbl", text: t });
    if (!p.W) { svg.append(lbl(180, 60, "Nhập độ rộng lòng đường W để xem mặt cắt")); svg.setAttribute("aria-label", "Chưa đủ số liệu để vẽ mặt cắt"); return; }
    const sw = Math.max(0, p.sidewalk || 0), med = p.medianW || 0, tot = sw * 2 + p.W + med, s = 330 / tot, X = (m) => 15 + m * s, y0 = 92;
    const half = med ? p.W / 2 : p.W;
    const rect = (x, w, y, hh, fill) => svg.append(h("svg:rect", { x: X(x), y, width: Math.max(0, w * s), height: hh, fill }));
    if (sw) { rect(0, sw, y0 - 4, 8, "#9aa5b4"); rect(sw + p.W + med, sw, y0 - 4, 8, "#9aa5b4"); }
    rect(sw, half, y0, 7, "#3b4452");
    if (med) { rect(sw + half, med, y0 - 5, 12, "#4f9d5d"); rect(sw + half + med, p.W / 2, y0, 7, "#3b4452"); }
    // vạch làn
    const L = p.lanes || 1, lw = p.W / L;
    for (let i = 1; i < L; i++) { let m = i * lw; m = med && m >= half - 1e-9 ? m + med : m; if (med && Math.abs(i * lw - half) < 1e-9) continue; svg.append(h("svg:rect", { x: X(sw + m) - 1, y: y0 + 2, width: 2, height: 3, fill: "#fff" })); }
    // trụ + cần + điểm sáng
    const Hpx = Math.min(74, Math.max(40, (p.H || 8) * s * 0.9)), top = y0 - 4 - Hpx;
    const pole = (pm, dir) => {
      const lx = pm + dir * (p.vuon || 0);
      svg.append(h("svg:line", { x1: X(pm), y1: y0 - 4, x2: X(pm), y2: top, stroke: "currentColor", "stroke-width": 3 }));
      svg.append(h("svg:line", { x1: X(pm), y1: top, x2: X(lx), y2: top, stroke: "currentColor", "stroke-width": 3 }));
      svg.append(h("svg:path", { d: `M${X(lx)} ${top + 4} L${X(lx) - 26} ${y0} L${X(lx) + 26} ${y0}Z`, fill: "#f5b400", opacity: ".15" }));
      svg.append(h("svg:circle", { cx: X(lx), cy: top + 4, r: 5, fill: "#f5b400" }));
    };
    const L0 = sw - p.setback, R0 = sw + p.W + med + p.setback;
    if (p.kind === "center") { pole(sw + half + med / 2, -1); svg.lastChild; pole(sw + half + med / 2, 1); }
    else { pole(L0, 1); if (p.kind === "opposite" || p.kind === "staggered") pole(R0, -1); }
    svg.append(lbl(X(sw + half / 2), y0 + 26, med ? `W ${fmt(p.W)} = 2 × ${fmt(p.W / 2)} m` : `W ${fmt(p.W)} m`));
    if (sw) svg.append(lbl(X(sw / 2), y0 + 26, `hè ${fmt(sw)}`));
    svg.append(lbl(X(p.kind === "center" ? sw + half + med / 2 : L0) + 6, top + Hpx / 2, `H ${p.H ? fmt(p.H) : "?"} m`, "start"));
    if (p.kind === "staggered") svg.append(lbl(X(R0) - 4, top - 6, "so le", "end"));
    svg.setAttribute("aria-label", `Mặt cắt: W ${fmt(p.W)} m, ${L} làn, ${String(r.arrangement || "1 bên")}${med ? `, dải phân cách ${fmt(med)} m` : ""}, H ${p.H ? fmt(p.H) : "chưa nhập"} m, cấp ${v.roadClass}`);
    svg.style.color = "var(--fg)";
  }

  render(!routes[0].tuyen);
  if (focus === "first") body.querySelector('[data-key="tuyen"]')?.focus();
  return { close, get routes() { return routes; } };
}

// ============================================================================
// Cake Studio controller. Drives the 4-step flow against the shared design
// state: Cake base → Style & message → Date & fulfilment → Review.
// ============================================================================

import { CONFIG, byId, money, sizesForShape, fillingsForFlavour, placementsForDecoration } from "./config.js";
import * as State from "./state.js";
import { initHeader, toast } from "./ui.js";
import { summarize, openWhatsApp, copyOrder } from "./order.js";

initHeader();

// ---- Apply any starting point from the URL ---------------------------------
const params = new URLSearchParams(location.search);
if (params.get("preset")) State.applyPreset(params.get("preset"));
else if (params.get("product")) State.applyProduct(params.get("product"));

// ---- 3D preview -------------------------------------------------------------
const stage = document.getElementById("studio-stage");
const poster = document.getElementById("studio-poster");
const fallbackNote = document.getElementById("fallback-note");
let viewer = null;

let previewUnavailable = false;

async function initPreview() {
  try {
    const { CakeViewer } = await import("./cake3d.js");
    viewer = new CakeViewer(stage, { spinButton: document.getElementById("spin-cake") });
    if (!viewer.init()) throw new Error("3D unavailable");
    viewer.setDesign(State.getDesign());
    requestAnimationFrame(() => {
      poster.classList.add("hidden");
      viewer.startIntro();
    });
  } catch {
    previewUnavailable = true;
    document.querySelector(".preview-tools").hidden = true;
    renderFallbackSummary();
  }
}

function renderFallbackSummary() {
  const d = State.getDesign();
  const shape = byId(CONFIG.shapes, d.shape).name;
  const frosting = byId(CONFIG.frostings, d.frostingId).name;
  const finish = byId(CONFIG.finishes, d.finishId).name;
  const details = [`${shape} cake`, frosting, finish, ...d.decorations.map((x) => byId(CONFIG.decorations, x.id).name)];
  if (d.message) details.push(`“${d.message}”`);
  const sample = CONFIG.products.find((p) => p.name === d.productName)
    || CONFIG.products.find((p) => p.frostingId === d.frostingId) || CONFIG.products[0];
  poster.querySelector("img").src = `assets/cakes/${sample.id}-640.webp`;
  fallbackNote.hidden = false;
  fallbackNote.textContent = `Sample photo · 3D unavailable. Your design: ${details.join(" · ")}.`;
}

document.getElementById("rot-left").addEventListener("click", () => viewer?.rotateBy(-0.6));
document.getElementById("rot-right").addEventListener("click", () => viewer?.rotateBy(0.6));
document.getElementById("reset-view").addEventListener("click", () => viewer?.resetView());

// ---- Build option groups ----------------------------------------------------
const el = (id) => document.getElementById(id);

function optionButton({ label, sub, pressed, disabled, reason, onClick }) {
  const b = document.createElement("button");
  b.className = "option";
  b.type = "button";
  b.setAttribute("aria-pressed", String(!!pressed));
  if (disabled) { b.disabled = true; }
  b.innerHTML = `<span class="opt-name">${label}</span>${sub || reason ? `<span class="opt-sub">${disabled ? reason : sub || ""}</span>` : ""}`;
  if (!disabled) b.addEventListener("click", onClick);
  return b;
}

// Presets (starting suggestions)
function renderPresets() {
  const row = el("preset-row");
  row.innerHTML = "";
  const d = State.getDesign();
  CONFIG.presets.forEach((pr) => {
    const b = document.createElement("button");
    b.className = "swatch-lg";
    b.type = "button";
    b.setAttribute("aria-pressed", String(d.presetId === pr.id));
    const photo = CONFIG.products.find((p) => p.presetId === pr.id);
    b.innerHTML = `<span class="dot" style="background-image:url(assets/cakes/${photo.id}-640.webp)"></span><span class="lbl">${pr.name}</span>`;
    b.addEventListener("click", () => { State.applyPreset(pr.id); toast(`${pr.name} applied — your message, date and fulfilment were kept.`); });
    row.appendChild(b);
  });
}

function renderShapes() {
  const wrap = el("shape-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  CONFIG.shapes.forEach((s) => {
    wrap.appendChild(optionButton({
      label: s.name, pressed: d.shape === s.id,
      onClick: () => {
        const pre = State.previewShapeChange(s.id);
        const corr = State.update({ shape: s.id });
        if (pre.sizeDropped) showCorrections(corr);
      },
    }));
  });
}

function renderSizes() {
  const wrap = el("size-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  const allowed = sizesForShape(d.shape).map((s) => s.id);
  CONFIG.sizes.forEach((s) => {
    const ok = allowed.includes(s.id);
    wrap.appendChild(optionButton({
      label: s.name,
      sub: `~${s.servings} servings · ${s.weightKg}kg · ${money(s.price)}`,
      pressed: d.sizeId === s.id,
      disabled: !ok,
      reason: `Not offered as a ${d.shape} cake`,
      onClick: () => State.update({ sizeId: s.id }),
    }));
  });
}

function renderFlavours() {
  const wrap = el("flavour-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  CONFIG.flavours.forEach((f) => {
    wrap.appendChild(optionButton({
      label: f.name, sub: f.price ? `+${money(f.price)}` : "",
      pressed: d.flavourId === f.id,
      onClick: () => { const corr = State.update({ flavourId: f.id }); showCorrections(corr); },
    }));
  });
}

function renderFillings() {
  const wrap = el("filling-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  const compatible = fillingsForFlavour(d.flavourId).map((f) => f.id);
  CONFIG.fillings.forEach((f) => {
    const ok = compatible.includes(f.id);
    wrap.appendChild(optionButton({
      label: f.name, sub: f.price ? `+${money(f.price)}` : "No charge",
      pressed: d.fillingId === f.id,
      disabled: !ok,
      reason: `Doesn't pair with ${byId(CONFIG.flavours, d.flavourId).name}`,
      onClick: () => State.update({ fillingId: f.id }),
    }));
  });
}

function renderFrostings() {
  const wrap = el("frosting-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  CONFIG.frostings.forEach((f) => {
    const b = document.createElement("button");
    b.className = "swatch-lg"; b.type = "button";
    b.setAttribute("aria-pressed", String(d.frostingId === f.id));
    b.setAttribute("aria-label", `Frosting: ${f.name}`);
    b.innerHTML = `<span class="dot" style="background:${f.hex}"></span><span class="lbl">${f.name}</span>`;
    b.addEventListener("click", () => State.update({ frostingId: f.id }));
    wrap.appendChild(b);
  });
}

function renderFinishes() {
  const wrap = el("finish-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  CONFIG.finishes.forEach((f) => {
    const heartNote = d.shape === "heart" && f.id !== "smooth";
    wrap.appendChild(optionButton({
      label: f.name,
      sub: (f.price ? `+${money(f.price)}` : "No charge") + (heartNote ? " · shown as a note on heart cakes" : ""),
      pressed: d.finishId === f.id,
      onClick: () => State.update({ finishId: f.id }),
    }));
  });
}

function renderDecorations() {
  const wrap = el("deco-opts"); wrap.innerHTML = "";
  const d = State.getDesign();
  CONFIG.decorations.forEach((deco) => {
    const chosen = d.decorations.find((x) => x.id === deco.id);
    const item = document.createElement("div");
    item.className = "deco-item";
    const placements = placementsForDecoration(deco.id);
    item.innerHTML = `
      <div class="deco-top">
        <label><input type="checkbox" ${chosen ? "checked" : ""} aria-describedby="deco-${deco.id}-sub"> ${deco.name}</label>
        <span class="deco-price">+${money(deco.price)}</span>
      </div>
      <div class="placement-row ${chosen ? "" : "hidden"}" role="group" aria-label="${deco.name} placement" id="deco-${deco.id}-pl"></div>`;
    const cb = item.querySelector("input");
    cb.addEventListener("change", () => State.toggleDecoration(deco.id));
    const plRow = item.querySelector(".placement-row");
    placements.forEach((pid) => {
      const p = document.createElement("button");
      p.className = "pill"; p.type = "button";
      p.textContent = byId(CONFIG.placements, pid).name;
      p.setAttribute("aria-pressed", String(chosen?.placement === pid));
      p.addEventListener("click", () => State.setDecorationPlacement(deco.id, pid));
      plRow.appendChild(p);
    });
    wrap.appendChild(item);
  });
}

// Message
const msgInput = el("msg-input");
const charCount = el("char-count");
el("msg-hint").textContent = `(up to ${CONFIG.bakery.messageCharLimit} characters)`;
msgInput.maxLength = CONFIG.bakery.messageCharLimit;
msgInput.addEventListener("input", () => { State.update({ message: msgInput.value }); });
function renderMessage() {
  const d = State.getDesign();
  if (msgInput.value !== d.message) msgInput.value = d.message;
  const n = d.message.length, lim = CONFIG.bakery.messageCharLimit;
  charCount.textContent = `${n} / ${lim}`;
  charCount.classList.toggle("over", n >= lim);
}

// Date & fulfilment
const dateInput = el("date-input");
const minDate = new Date(Date.now() + CONFIG.bakery.leadTimeDays * 86400000);
dateInput.min = minDate.toISOString().slice(0, 10);
el("leadtime-note").textContent = `Earliest available date is ${minDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} (${CONFIG.bakery.leadTimeDays}-day lead time). Treated as a preference until confirmed.`;
el("pickup-sub").textContent = CONFIG.bakery.pickupAddress;
el("areas-list").textContent = CONFIG.bakery.deliveryAreas.join(", ");
dateInput.addEventListener("change", () => { State.update({ date: dateInput.value }); validateDate(); });

function validateDate() {
  const d = State.getDesign();
  const err = el("date-error");
  if (d.date && d.date < dateInput.min) {
    err.hidden = false;
    err.querySelector("span:last-child").textContent = `We need at least ${CONFIG.bakery.leadTimeDays} days. Please pick ${minDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })} or later, or ask us about this date in chat.`;
    return false;
  }
  err.hidden = true;
  return true;
}

el("fulfilment-opts").querySelectorAll("[data-f]").forEach((btn) => {
  btn.addEventListener("click", () => State.update({ fulfilment: btn.dataset.f }));
});
el("area-input").addEventListener("input", (e) => State.update({ deliveryArea: e.target.value }));

function renderFulfilment() {
  const d = State.getDesign();
  el("fulfilment-opts").querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === d.fulfilment)));
  el("delivery-field").hidden = d.fulfilment !== "delivery";
  if (dateInput.value !== d.date) dateInput.value = d.date;
  const area = el("area-input"); if (area.value !== d.deliveryArea) area.value = d.deliveryArea;
}

// ---- Corrections banner -----------------------------------------------------
const corrBox = el("corrections");
function showCorrections(list) {
  if (!list || !list.length) return;
  corrBox.innerHTML = `<div class="notice"><span aria-hidden="true">ℹ️</span><span>${list.join(" ")}</span></div>`;
  clearTimeout(showCorrections._t);
  showCorrections._t = setTimeout(() => { corrBox.innerHTML = ""; }, 7000);
}

// ---- Review -----------------------------------------------------------------
function renderReview() {
  const d = State.getDesign();
  const { design_rows, fulfilment_rows, priceLabel, quoteOnly, total } = summarize(d);
  const groups = el("review-groups");
  groups.innerHTML = "";

  groups.appendChild(reviewGroup("Your design", design_rows, 0));
  groups.appendChild(reviewGroup("Date & fulfilment", fulfilment_rows, 2));

  // Price lines
  const { lines } = State.price();
  const ul = el("price-lines");
  ul.innerHTML = lines.map((l) => `<li><span>${l.label}</span><span>${money(l.amount)}</span></li>`).join("");
  el("total-amt").textContent = quoteOnly ? "Quote" : money(total);
  el("total-label").textContent = quoteOnly ? "Awaiting quote" : "Estimated total";
}

function reviewGroup(title, rows, stepTo) {
  const g = document.createElement("div");
  g.className = "review-group";
  g.innerHTML = `<h3>${title} <button class="edit-link" type="button">Edit</button></h3>` +
    rows.map(([k, v]) => `<div class="review-row"><dt>${k}</dt><dd>${v ?? "—"}</dd></div>`).join("");
  g.querySelector(".edit-link").addEventListener("click", () => goTo(stepTo));
  return g;
}

// ---- Steps ------------------------------------------------------------------
const panels = [...document.querySelectorAll(".step-panel")];
const stepBtns = [...document.querySelectorAll(".step-btn")];
const prevBtn = el("prev-step"), nextBtn = el("next-step");
let step = Math.min(3, Math.max(0, parseInt(params.get("step") ?? "0", 10) || 0));

function goTo(n, focus = true) {
  step = Math.max(0, Math.min(3, n));
  panels.forEach((p) => p.classList.toggle("active", +p.dataset.panel === step));
  stepBtns.forEach((b) => {
    const i = +b.dataset.step;
    b.setAttribute("aria-current", i === step ? "step" : "false");
    b.classList.toggle("done", i < step);
  });
  prevBtn.style.visibility = step === 0 ? "hidden" : "visible";
  nextBtn.textContent = step === 2 ? "Review →" : "Next →";
  nextBtn.style.display = step === 3 ? "none" : "";
  if (step === 3) renderReview();
  syncSticky();
  if (focus) {
    const panel = panels[step];
    panel.setAttribute("tabindex", "-1");
    panel.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 920px)").matches) {
      el("options").scrollIntoView({ block: "start", behavior: "instant" });
    }
  }
}
stepBtns.forEach((b) => b.addEventListener("click", () => goTo(+b.dataset.step)));
prevBtn.addEventListener("click", () => goTo(step - 1));
nextBtn.addEventListener("click", () => {
  if (step === 2 && !validateDate()) { dateInput.focus(); return; }
  goTo(step + 1);
});

// ---- Sticky mobile bar ------------------------------------------------------
const sbAmt = el("sb-amt"), sbAction = el("sb-action");
function syncSticky() {
  const { total, quoteOnly } = State.price();
  sbAmt.textContent = quoteOnly ? "Quote" : money(total);
  sbAction.textContent = step === 3 ? "Send on WhatsApp" : (step === 2 ? "Review →" : "Next →");
}
sbAction.addEventListener("click", () => {
  if (step === 3) sendWhatsApp();
  else { if (step === 2 && !validateDate()) { dateInput.focus(); return; } goTo(step + 1); }
});

// ---- WhatsApp + copy --------------------------------------------------------
function sendWhatsApp() {
  openWhatsApp(State.getDesign());
  toast("Opening WhatsApp — review the draft, then send it yourself.");
}
el("wa-send").addEventListener("click", sendWhatsApp);
el("copy-order").addEventListener("click", async () => {
  const ok = await copyOrder(State.getDesign());
  toast(ok ? "Order details copied to your clipboard." : "Couldn't copy automatically — please select and copy the summary.");
});

// ---- Start over -------------------------------------------------------------
el("start-over").addEventListener("click", () => {
  if (confirm("Start over? This clears your current cake design. Your preferred date and fulfilment choice will also reset.")) {
    State.reset();
    toast("Design reset.");
    goTo(0);
  }
});

// ---- Re-render everything on state change -----------------------------------
function renderAll() {
  renderPresets();
  renderShapes();
  renderSizes();
  renderFlavours();
  renderFillings();
  renderFrostings();
  renderFinishes();
  renderDecorations();
  renderMessage();
  renderFulfilment();
  syncSticky();
  if (step === 3) renderReview();
  if (viewer?.ok) viewer.setDesign(State.getDesign());
  else if (previewUnavailable) renderFallbackSummary();
}

State.subscribe(renderAll);
renderAll();
goTo(step, false);
initPreview();

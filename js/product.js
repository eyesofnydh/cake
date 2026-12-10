// ============================================================================
// Product detail: exterior + slice photo, specs, size selector, price, and a
// WhatsApp request for the selected cake (plus a studio shortcut when the
// design can be represented by the customizer).
// ============================================================================

import { CONFIG, byId, money } from "./config.js";
import { applyProduct, update, getDesign } from "./state.js";
import { initHeader, cakePhoto, footerHTML, toast } from "./ui.js";
import { openWhatsApp, copyOrder } from "./order.js";

document.getElementById("site-footer").innerHTML = footerHTML();
initHeader();

const id = new URLSearchParams(location.search).get("id");
const p = byId(CONFIG.products, id);
const root = document.getElementById("product");

if (!p) {
  root.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem"><h2>Cake not found</h2><p class="muted">That cake isn't in the collection.</p><a class="btn btn-primary" href="shop.html">Back to shop</a></div>`;
} else {
  document.title = `${p.name} — Cake Plus`;
  const flavour = byId(CONFIG.flavours, p.flavourId);
  const filling = byId(CONFIG.fillings, p.fillingId);
  const sizes = p.quoteOnly ? CONFIG.sizes.filter((s) => s.id === "tier2") : CONFIG.sizes.filter((s) => s.shapes.includes("round") && s.id !== "tier2");

  // Media column (exterior + slice)
  const media = document.createElement("div");
  const exterior = document.createElement("div");
  exterior.className = "card-media";
  exterior.style.borderRadius = "var(--radius-lg)";
  exterior.style.aspectRatio = "1/1";
  exterior.appendChild(cakePhoto(p.frostingId, "Sample photo"));
  const slice = document.createElement("div");
  slice.className = "card-media";
  slice.style.cssText = "border-radius:var(--radius);aspect-ratio:16/9;margin-top:1rem";
  slice.appendChild(slicePhoto(p.frostingId));
  media.append(exterior, slice);

  // Info column
  const info = document.createElement("div");
  const occ = byId(CONFIG.occasions, p.occasion)?.name || "";
  const priceStr = p.quoteOnly ? "Quote on request" : `<span class="price" style="font-size:1.6rem">from ${money(p.startingPrice)}</span>`;

  info.innerHTML = `
    <span class="chip">${occ}</span>
    <h1 style="font-size:clamp(2rem,4vw,3rem);margin:0.6rem 0 0.4rem">${p.name}</h1>
    <p class="muted" style="font-size:1.05rem">${p.note}</p>
    <div style="margin:1rem 0 1.4rem">${priceStr}</div>

    <dl class="review-group" style="display:grid;gap:0.2rem">
      <div class="review-row"><dt>Flavour</dt><dd>${flavour?.name}</dd></div>
      <div class="review-row"><dt>Filling</dt><dd>${filling?.name}</dd></div>
      <div class="review-row"><dt>Servings</dt><dd>~${p.servings}</dd></div>
      <div class="review-row"><dt>Lead time</dt><dd>${CONFIG.bakery.leadTimeDays}+ days</dd></div>
    </dl>

    <div class="field" style="margin-top:1.4rem">
      <span class="field-label">Size</span>
      <div class="options" id="size-opts"></div>
    </div>

    <div class="field">
      <label for="date-input">Preferred date <span class="field-hint">optional</span></label>
      <input type="date" id="date-input" class="text-input" />
    </div>
    <div class="field">
      <span class="field-label">Pickup or delivery</span>
      <div class="radio-row" id="fulfil">
        <button class="radio-tile" data-f="pickup" aria-pressed="true"><strong>Pickup</strong></button>
        <button class="radio-tile" data-f="delivery" aria-pressed="false"><strong>Delivery</strong></button>
      </div>
    </div>

    <div class="step-nav" style="flex-direction:column;gap:0.7rem;margin-top:1.4rem">
      <button class="btn btn-wa btn-lg" id="wa" style="width:100%">Request this cake on WhatsApp</button>
      ${p.customizable ? `<a class="btn btn-secondary" id="studio" style="width:100%">Customise in the 3D studio</a>` : ""}
      <button class="btn btn-ghost" id="copy" style="width:100%">Copy order details</button>
    </div>

    <p class="notice" style="margin-top:1.2rem"><span aria-hidden="true">ℹ️</span><span>Contains gluten, dairy and egg; may contain nuts. The bakery confirms availability, final price and any delivery charge on WhatsApp.</span></p>
  `;

  root.append(media, info);

  // Seed shared design from this product so the WhatsApp message & studio match.
  applyProduct(p.id);

  // Size options
  const sizeWrap = info.querySelector("#size-opts");
  let selectedSize = getDesign().sizeId;
  if (!sizes.some((s) => s.id === selectedSize)) { selectedSize = sizes[0].id; update({ sizeId: selectedSize }); }
  function renderSizes() {
    sizeWrap.innerHTML = "";
    sizes.forEach((s) => {
      const b = document.createElement("button");
      b.className = "option"; b.type = "button";
      b.setAttribute("aria-pressed", String(s.id === selectedSize));
      b.innerHTML = `<span class="opt-name">${s.name}</span><span class="opt-sub">~${s.servings} servings · ${money(s.price)}</span>`;
      b.addEventListener("click", () => { selectedSize = s.id; update({ sizeId: s.id }); renderSizes(); });
      sizeWrap.appendChild(b);
    });
  }
  renderSizes();

  // Date + fulfilment
  const dateInput = info.querySelector("#date-input");
  dateInput.min = new Date(Date.now() + CONFIG.bakery.leadTimeDays * 86400000).toISOString().slice(0, 10);
  dateInput.addEventListener("change", () => update({ date: dateInput.value }));
  info.querySelectorAll("#fulfil [data-f]").forEach((b) => b.addEventListener("click", () => {
    update({ fulfilment: b.dataset.f });
    info.querySelectorAll("#fulfil [data-f]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));

  // Actions
  info.querySelector("#wa").addEventListener("click", () => { openWhatsApp(getDesign()); toast("Opening WhatsApp — review the draft, then send it yourself."); });
  info.querySelector("#copy").addEventListener("click", async () => { const ok = await copyOrder(getDesign()); toast(ok ? "Order details copied." : "Couldn't copy — please copy the summary manually."); });
  const studioLink = info.querySelector("#studio");
  if (studioLink) studioLink.href = p.presetId ? `studio.html?preset=${p.presetId}` : `studio.html?product=${p.id}`;
}

// A simple CSS "slice" photo to accompany the exterior.
function slicePhoto(frostingId) {
  const f = byId(CONFIG.frostings, frostingId) || CONFIG.frostings[0];
  const wrap = document.createElement("div");
  wrap.className = "cake-photo";
  wrap.style.background = "radial-gradient(70% 70% at 50% 40%, #fff, var(--ivory-2))";
  wrap.innerHTML = `
    <div style="width:52%;height:62%;border-radius:8px 8px 10px 10px;overflow:hidden;box-shadow:var(--shadow);display:flex;flex-direction:column">
      <div style="height:22%;background:${f.hex}"></div>
      <div style="flex:1;background:repeating-linear-gradient(180deg,#f3e3c9 0 26%,#caa36f 26% 34%,#f3e3c9 34% 60%,#caa36f 60% 68%,#f3e3c9 68% 100%)"></div>
    </div>
    <span class="photo-tag">Slice · sample</span>`;
  return wrap;
}

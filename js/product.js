import { CONFIG, byId, money } from "./config.js";
import { applyProduct, update, getDesign, price } from "./state.js";
import { initHeader, cakePhoto, slicePhoto, productCard, footerHTML, toast } from "./ui.js";
import { openWhatsApp, copyOrder } from "./order.js";

document.getElementById("site-footer").innerHTML = footerHTML();
initHeader();
const id = new URLSearchParams(location.search).get("id") || "berry-celebration";
const product = byId(CONFIG.products, id);
const root = document.getElementById("product");

if (!product) {
  root.innerHTML = '<div class="missing-product"><h1>Cake not found</h1><p>That cake is outside the current collection.</p><a class="btn btn-primary" href="shop.html">Back to shop</a></div>';
} else {
  renderProduct(product);
}

function renderProduct(p) {
  document.title = `${p.name} — Cake Plus`;
  const previous = getDesign();
  applyProduct(p.id);
  const sizes = CONFIG.sizes.filter((s) => p.quoteOnly ? s.id === "tier2" : s.id !== "tier2");
  if (previous.productName === p.name && sizes.some((s) => s.id === previous.sizeId)) update({ sizeId: previous.sizeId });
  const flavour = byId(CONFIG.flavours, p.flavourId);
  const filling = byId(CONFIG.fillings, p.fillingId);
  const occasion = byId(CONFIG.occasions, p.occasion);
  const ready = getDesign();
  root.innerHTML = `
    <div class="product-gallery">
      <div class="product-media" id="product-media"></div>
      <div class="photo-choices" role="group" aria-label="Product photos"></div>
      <dl class="tasting-notes product-notes"><div><dt>Sponge</dt><dd>${flavour.name}</dd></div><div><dt>Filling</dt><dd>${filling.name}</dd></div></dl>
    </div>
    <div class="product-info">
      <p class="eyebrow">${occasion.name}</p><h1>${p.name}</h1><p class="product-lede">${p.note}</p>
      <div class="order-estimate"><div><span class="micro">Design estimate</span><strong id="product-price"></strong></div><span id="product-servings"></span></div>
      <div class="field"><span class="field-label">Choose a size</span><div class="options" id="size-opts"></div></div>
      <div class="field"><label for="date-input">Preferred date <span class="field-hint">optional · ${CONFIG.bakery.leadTimeDays}-day lead time</span></label><input type="date" id="date-input" class="text-input"></div>
      <div class="field"><span class="field-label">How will you get it?</span><div class="radio-row" id="fulfil">
        <button class="radio-tile" data-f="pickup">Pickup</button><button class="radio-tile" data-f="delivery">Delivery</button>
      </div></div>
      <div class="field" id="product-area" hidden><label for="delivery-area">Delivery area or PIN code</label><input class="text-input" id="delivery-area" autocomplete="postal-code"></div>
      <div class="order-actions"><button class="btn btn-wa btn-lg" id="wa">Request on WhatsApp ↗</button>
        ${p.customizable ? `<a class="btn btn-secondary" href="studio.html?product=${p.id}" id="studio">Customise in the 3D studio ↗</a>` : ""}
        <button class="copy-link" id="copy">Copy order details</button>
      </div>
      <details class="product-detail"><summary>Allergens &amp; storage</summary><p>Contains gluten, dairy and egg. May contain nuts. Refrigerate and enjoy within three days. Mention any allergies when ordering.</p></details>
      <details class="product-detail"><summary>Delivery &amp; pickup</summary><p>Pickup at ${CONFIG.bakery.pickupAddress}. Delivery areas include ${CONFIG.bakery.deliveryAreas.join(", ")}. The bakery confirms your date, final price and any delivery charge in chat.</p></details>
    </div>`;

  const gallery = root.querySelector("#product-media");
  const choices = root.querySelector(".photo-choices");
  const exterior = cakePhoto(p.id, "(max-width: 700px) 100vw, 50vw");
  const slice = slicePhoto(p);
  for (const [index, image] of [exterior, slice].entries()) {
    image.loading = index ? "lazy" : "eager";
    image.hidden = index !== 0;
    gallery.appendChild(image);
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(index === 0));
    const thumbnail = index ? slicePhoto(p) : cakePhoto(p.id, "54px");
    thumbnail.alt = "";
    button.append(thumbnail, index ? "Inside slice" : "Whole cake");
    button.addEventListener("click", () => {
      for (const img of gallery.children) img.hidden = img !== image;
      for (const b of choices.children) b.setAttribute("aria-pressed", String(b === button));
    });
    choices.appendChild(button);
  }

  const sizeWrap = root.querySelector("#size-opts");
  for (const size of sizes) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option";
    button.dataset.size = size.id;
    button.innerHTML = `<span class="opt-name">${size.name}</span><span class="opt-sub">${size.weightKg} kg · ${size.servings} servings</span>`;
    button.addEventListener("click", () => { update({ sizeId: size.id }); showSelection(); });
    sizeWrap.appendChild(button);
  }
  function showSelection() {
    const d = getDesign();
    const size = byId(CONFIG.sizes, d.sizeId);
    const estimate = price();
    root.querySelector("#product-price").textContent = estimate.quoteOnly ? "Quote on request" : money(estimate.total);
    root.querySelector("#product-servings").textContent = `~${size.servings} servings · ${size.weightKg} kg`;
    sizeWrap.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.size === d.sizeId)));
    root.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === d.fulfilment)));
    root.querySelector("#product-area").hidden = d.fulfilment !== "delivery";
  }
  showSelection();
  const date = root.querySelector("#date-input");
  date.min = new Date(Date.now() + CONFIG.bakery.leadTimeDays * 86400000).toISOString().slice(0,10);
  date.value = ready.date;
  date.addEventListener("change", () => update({ date: date.value }));
  const area = root.querySelector("#delivery-area");
  area.value = ready.deliveryArea;
  area.addEventListener("input", () => update({ deliveryArea: area.value }));
  root.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { update({ fulfilment: b.dataset.f }); showSelection(); }));
  root.querySelector("#wa").addEventListener("click", () => {
    if (date.reportValidity()) { openWhatsApp(getDesign()); toast("WhatsApp draft opened."); }
  });
  root.querySelector("#copy").addEventListener("click", async () => {
    if (date.reportValidity()) toast(await copyOrder(getDesign()) ? "Order details copied." : "Copy unavailable on this device.");
  });
  const related = CONFIG.products.filter((item) => item !== p).sort((a,b) => Number(b.occasion === p.occasion) - Number(a.occasion === p.occasion));
  const shelf = document.getElementById("related-cakes");
  shelf.hidden = false;
  related.slice(0,3).forEach((item) => shelf.querySelector(".grid").appendChild(productCard(item)));
}

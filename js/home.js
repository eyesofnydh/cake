// ============================================================================
// Homepage: hero 3D cake + frosting swatches (carried into the studio),
// and the catalogue-driven sections.
// ============================================================================

import { CONFIG, byId, money } from "./config.js";
import { getDesign, update } from "./state.js";
import { CakeViewer, webglAvailable } from "./cake3d.js";
import { initHeader, initReveals, cakePhoto, footerHTML } from "./ui.js";

document.getElementById("site-footer").innerHTML = footerHTML();
initHeader();
initReveals();

// ---- Hero 3D ----------------------------------------------------------------
const stage = document.getElementById("hero-stage");
const poster = document.getElementById("hero-poster");
let viewer = null;
const design = getDesign();

if (webglAvailable()) {
  viewer = new CakeViewer(stage, {
    interactive: true,
    onReady: () => {
      viewer.setDesign(getDesign());
      // Swap poster for the live model once it has rendered its first frame.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        poster.classList.add("hidden");
        viewer.startIntro();
      }));
    },
    onFail: showHeroFallback,
  });
  if (!viewer.init()) showHeroFallback();
} else {
  showHeroFallback();
}

function showHeroFallback() {
  // Keep the finished-looking poster; label it so it never reads as broken.
  poster.classList.remove("hidden");
  poster.querySelector(".poster-cake")?.style.setProperty(
    "background",
    `linear-gradient(180deg, #f6dfe6 0%, ${byId(CONFIG.frostings, getDesign().frostingId).hex} 60%, #b8647e 100%)`
  );
}

// ---- Frosting swatches (hero) ----------------------------------------------
const swatchWrap = document.getElementById("hero-swatches");
const heroFrostings = CONFIG.frostings.slice(0, 3); // three named swatches
heroFrostings.forEach((f) => {
  const b = document.createElement("button");
  b.className = "swatch";
  b.style.background = f.hex;
  b.setAttribute("aria-label", `Frosting: ${f.name}`);
  b.setAttribute("aria-pressed", String(f.id === design.frostingId));
  b.addEventListener("click", () => selectFrosting(f.id));
  swatchWrap.appendChild(b);
});

function selectFrosting(id) {
  update({ frostingId: id });          // carries into the studio via shared state
  [...swatchWrap.children].forEach((el, i) => el.setAttribute("aria-pressed", String(heroFrostings[i].id === id)));
  if (viewer?.ok) viewer.setDesign(getDesign());
  else showHeroFallback();
}

document.getElementById("rot-left").addEventListener("click", () => viewer?.rotateBy(-0.6));
document.getElementById("rot-right").addEventListener("click", () => viewer?.rotateBy(0.6));

// ---- Occasions --------------------------------------------------------------
const occGrid = document.getElementById("occasion-grid");
CONFIG.occasions.forEach((o) => {
  const a = document.createElement("a");
  a.className = "occasion";
  a.href = `shop.html?occasion=${o.id}`;
  a.innerHTML = `<div class="occ-bg" style="background:radial-gradient(120% 90% at 50% 20%, ${shadeMix(o.accent)} , ${o.accent})"></div><h3>${o.name}</h3>`;
  occGrid.appendChild(a);
});

// ---- Best sellers -----------------------------------------------------------
const bestGrid = document.getElementById("bestsellers-grid");
CONFIG.products.filter((p) => p.bestSeller).forEach((p) => bestGrid.appendChild(productCard(p)));

function productCard(p) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = `product.html?id=${p.id}`;
  const media = document.createElement("div");
  media.className = "card-media";
  media.appendChild(cakePhoto(p.frostingId, "Sample photo"));
  a.appendChild(media);
  const priceStr = p.quoteOnly ? `<span class="price">Quote</span>` : `<span class="price"><small>from</small> ${money(p.startingPrice)}</span>`;
  const body = document.createElement("div");
  body.className = "card-body";
  body.innerHTML = `
    <h3>${p.name}</h3>
    <p class="muted" style="font-size:0.9rem;margin:0">${p.note}</p>
    <div class="card-meta">${priceStr}<span class="servings">~${p.servings} servings</span></div>`;
  a.appendChild(body);
  return a;
}

// ---- Studio feature presets -------------------------------------------------
const presetGrid = document.getElementById("preset-grid");
CONFIG.presets.forEach((pr) => {
  const card = document.createElement("div");
  card.className = "preset-card";
  const media = document.createElement("div");
  media.className = "card-media";
  media.appendChild(cakePhoto(pr.design.frostingId, "Preset"));
  const finish = byId(CONFIG.finishes, pr.design.finishId).name;
  const decoNames = pr.design.decorations.map((d) => byId(CONFIG.decorations, d.id).name);
  card.appendChild(media);
  const body = document.createElement("div");
  body.className = "card-body";
  body.innerHTML = `
    <h3>${pr.name}</h3>
    <p class="muted" style="font-size:0.9rem">${pr.blurb}</p>
    <div class="chips"><span class="chip">${byId(CONFIG.frostings, pr.design.frostingId).name}</span><span class="chip">${finish}</span>${decoNames.map((n) => `<span class="chip">${n}</span>`).join("")}</div>
    <a href="studio.html?preset=${pr.id}" class="btn btn-primary" style="margin-top:0.9rem">Open in studio</a>`;
  card.appendChild(body);
  presetGrid.appendChild(card);
});

// ---- Gallery ----------------------------------------------------------------
const gallery = document.getElementById("gallery");
const galleryFrostings = ["blush", "cocoa", "vanilla", "lavender", "pistachio", "blush"];
galleryFrostings.forEach((fid, i) => {
  const fig = document.createElement("figure");
  const media = document.createElement("div");
  media.className = "card-media";
  media.style.height = `${180 + (i % 3) * 50}px`;
  media.appendChild(cakePhoto(fid, "Our kitchen"));
  fig.appendChild(media);
  gallery.appendChild(fig);
});

// ---- Reviews ----------------------------------------------------------------
const reviews = [
  { text: "The studio made it so easy to picture the cake. It arrived exactly as designed.", who: "Priya & Sam" },
  { text: "Ordered on WhatsApp in two minutes. The drip chocolate was unreal.", who: "Marcus T." },
];
const reviewsWrap = document.getElementById("reviews");
reviews.forEach((r) => {
  const d = document.createElement("div");
  d.className = "review";
  d.innerHTML = `<div class="stars" aria-label="5 out of 5 stars">★★★★★</div><blockquote>“${r.text}”</blockquote><cite>— ${r.who}</cite>`;
  reviewsWrap.appendChild(d);
});

// ---- Delivery / pickup info -------------------------------------------------
const b = CONFIG.bakery;
const info = [
  ["Pickup", `${b.pickupAddress}<br>${b.hours}`],
  ["Delivery areas", b.deliveryAreas.join(", ") + ". Share your area in chat to confirm coverage and any charge."],
  ["Lead time", `Please allow at least ${b.leadTimeDays} days. Dates are treated as a preference until we confirm in chat.`],
  ["Allergens & storage", "Cakes may contain gluten, dairy, egg and nuts. Store refrigerated and enjoy within 3 days. Tell us about allergies when you order."],
];
const infoGrid = document.getElementById("info-grid");
info.forEach(([h, body]) => {
  const d = document.createElement("div");
  d.className = "info-item";
  d.innerHTML = `<h3>${h}</h3><p class="muted">${body}</p>`;
  infoGrid.appendChild(d);
});

function shadeMix(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + 50), g = Math.min(255, ((n >> 8) & 255) + 40), bb = Math.min(255, (n & 255) + 40);
  return `#${((r << 16) | (g << 8) | bb).toString(16).padStart(6, "0")}`;
}

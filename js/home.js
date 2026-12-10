import { CONFIG, byId } from "./config.js";
import { getDesign, update } from "./state.js";
import { initHeader, initReveals, cakePhoto, slicePhoto, productCard, footerHTML } from "./ui.js";

document.getElementById("site-footer").innerHTML = footerHTML();
initHeader();

const hero = document.querySelector(".hero");
const photos = document.getElementById("hero-photos");
const stage = document.getElementById("hero-stage");
const modeButton = document.getElementById("hero-mode");
const photoCaption = document.getElementById("hero-caption");
const rotateTools = document.getElementById("hero-rotate");
const swatches = document.getElementById("hero-swatches");
const featured = CONFIG.presets.map((preset) => ({
  preset,
  product: CONFIG.products.find((p) => p.presetId === preset.id),
  frosting: byId(CONFIG.frostings, preset.design.frostingId),
}));
let viewer;
let showingModel = false;

featured.forEach(({ frosting, product }) => {
  if (!photos.querySelector(`[data-frosting="${frosting.id}"]`)) {
    const photo = cakePhoto(product.id, "(max-width: 700px) 100vw, 64vw");
    photo.dataset.frosting = frosting.id;
    photo.className = "featured-photo";
    photo.setAttribute("aria-hidden", "true");
    photos.appendChild(photo);
  }
  const button = document.createElement("button");
  button.className = "swatch";
  button.type = "button";
  button.style.setProperty("--swatch", frosting.hex);
  button.setAttribute("aria-label", `Try ${frosting.name} frosting`);
  button.title = frosting.name;
  button.addEventListener("click", () => {
    update({ frostingId: frosting.id });
    showFrosting(frosting.id);
    if (showingModel) viewer.setDesign(getDesign());
  });
  swatches.appendChild(button);
});

function showFrosting(id) {
  const selected = featured.find((item) => item.frosting.id === id);
  const sample = selected || featured[0];
  hero.dataset.tone = sample.frosting.id;
  document.getElementById("frosting-name").textContent = byId(CONFIG.frostings, id)?.name || sample.frosting.name;
  photoCaption.textContent = showingModel ? "Your design" : sample.preset.name;
  featured.forEach(({ frosting }, index) => {
    swatches.children[index].setAttribute("aria-pressed", String(frosting.id === id));
    const photo = photos.querySelector(`[data-frosting="${frosting.id}"]`);
    photo.classList.toggle("active", frosting.id === sample.frosting.id);
    photo.setAttribute("aria-hidden", String(frosting.id !== sample.frosting.id));
  });
}
showFrosting(getDesign().frostingId);

modeButton.addEventListener("click", async () => {
  const label = modeButton.querySelector("span");
  if (!viewer && !showingModel) {
    modeButton.disabled = true;
    label.textContent = "Loading 3D…";
    try {
      const { CakeViewer } = await import("./cake3d.js");
      stage.hidden = false;
      viewer = new CakeViewer(stage, { spinButton: document.getElementById("spin-cake") });
      if (!viewer.init()) throw new Error("3D unavailable");
      viewer.setDesign(getDesign());
      viewer.startIntro();
    } catch {
      viewer = null;
      stage.hidden = true;
      label.textContent = "3D unavailable";
      return;
    }
    modeButton.disabled = false;
  }
  showingModel = !showingModel;
  stage.hidden = !showingModel;
  photos.hidden = showingModel;
  rotateTools.hidden = !showingModel;
  modeButton.setAttribute("aria-pressed", String(showingModel));
  label.textContent = showingModel ? "View photo" : "View in 3D";
  if (showingModel) viewer.setDesign(getDesign());
  else viewer.setSpinning(false);
  showFrosting(getDesign().frostingId);
});
document.getElementById("rot-left").addEventListener("click", () => viewer?.rotateBy(-0.6));
document.getElementById("rot-right").addEventListener("click", () => viewer?.rotateBy(0.6));

const track = document.getElementById("ribbon-track");
const flavours = [...CONFIG.flavours.map((f) => f.name), "Raspberry blush"];
const list = document.createElement("div");
list.className = "ribbon-list";
flavours.forEach((name) => {
  const item = document.createElement("span");
  item.textContent = name;
  list.appendChild(item);
});
const copy = list.cloneNode(true);
copy.setAttribute("aria-hidden", "true");
track.append(list, copy);
const pause = document.getElementById("ribbon-control");
pause.addEventListener("click", () => {
  const paused = track.classList.toggle("paused");
  pause.setAttribute("aria-label", paused ? "Play flavour ribbon" : "Pause flavour ribbon");
  pause.firstElementChild.textContent = paused ? "▷" : "Ⅱ";
});

const occasionPhotos = { birthday: "classic-vanilla", anniversary: "berry-celebration", wedding: "wedding-tier", celebration: "lemon-dream" };
const occGrid = document.getElementById("occasion-grid");
CONFIG.occasions.forEach((occasion) => {
  const link = document.createElement("a");
  link.className = "occasion";
  link.href = `shop.html?occasion=${occasion.id}`;
  link.innerHTML = `<h3>${occasion.name}</h3><span aria-hidden="true">↗</span>`;
  link.prepend(cakePhoto(occasionPhotos[occasion.id]));
  occGrid.appendChild(link);
});

const bestGrid = document.getElementById("bestsellers-grid");
CONFIG.products.filter((p) => p.bestSeller).forEach((p) => bestGrid.appendChild(productCard(p)));

// ---- Studio feature presets -------------------------------------------------
const presetGrid = document.getElementById("preset-grid");
function showRecipe(preset) {
  const product = CONFIG.products.find((p) => p.presetId === preset.id);
  const flavour = byId(CONFIG.flavours, preset.design.flavourId).name;
  const filling = byId(CONFIG.fillings, preset.design.fillingId).name;
  const finish = byId(CONFIG.finishes, preset.design.finishId).name;
  document.getElementById("tasting-photo").replaceChildren(slicePhoto(product));
  document.getElementById("tasting-recipe").innerHTML = `<h3>${preset.name}</h3><dl class="tasting-notes"><div><dt>Sponge</dt><dd>${flavour}</dd></div><div><dt>Filling</dt><dd>${filling}</dd></div><div><dt>Finish</dt><dd>${finish}</dd></div></dl>`;
  document.getElementById("tasting-link").href = `studio.html?preset=${preset.id}&view=slice`;
  for (const b of presetGrid.children) b.setAttribute("aria-pressed", String(b.dataset.preset === preset.id));
}
CONFIG.presets.forEach((preset) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "recipe-pill";
  b.dataset.preset = preset.id;
  b.textContent = preset.name;
  b.addEventListener("click", () => showRecipe(preset));
  presetGrid.appendChild(b);
});
showRecipe(CONFIG.presets[0]);

// ---- Gallery ----------------------------------------------------------------
const gallery = document.getElementById("gallery");
CONFIG.products.forEach((p) => {
  const fig = document.createElement("figure");
  const link = document.createElement("a");
  link.href = `product.html?id=${p.id}`;
  link.setAttribute("aria-label", `View ${p.name}`);
  link.appendChild(cakePhoto(p.id, "(max-width: 700px) 50vw, 22vw"));
  fig.appendChild(link);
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


document.querySelectorAll(".card, .occasion, .preset-card, .gallery figure").forEach((card, i) => {
  card.classList.add("reveal");
  card.style.setProperty("--delay", `${(i % 3) * 65}ms`);
});
initReveals();

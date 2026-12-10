// ============================================================================
// Collection page: filter the catalogue by occasion, flavour and size.
// ============================================================================

import { CONFIG, byId, money } from "./config.js";
import { initHeader, cakePhoto, footerHTML } from "./ui.js";

document.getElementById("site-footer").innerHTML = footerHTML();
initHeader();

const grid = document.getElementById("shop-grid");
const empty = document.getElementById("empty-state");
const fOcc = document.getElementById("f-occasion");
const fFlav = document.getElementById("f-flavour");
const fSize = document.getElementById("f-size");
const clearBtn = document.getElementById("clear-filters");

// Populate selects
fOcc.innerHTML = `<option value="">All occasions</option>` + CONFIG.occasions.map((o) => `<option value="${o.id}">${o.name}</option>`).join("");
fFlav.innerHTML = `<option value="">All flavours</option>` + CONFIG.flavours.map((f) => `<option value="${f.id}">${f.name}</option>`).join("");
fSize.innerHTML = `<option value="">All sizes</option>` + CONFIG.sizes.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");

// Preselect occasion from URL
const params = new URLSearchParams(location.search);
if (params.get("occasion")) fOcc.value = params.get("occasion");

[fOcc, fFlav, fSize].forEach((s) => s.addEventListener("change", render));
clearBtn.addEventListener("click", clearFilters);
document.getElementById("empty-clear").addEventListener("click", clearFilters);

function clearFilters() { fOcc.value = ""; fFlav.value = ""; fSize.value = ""; render(); }

function render() {
  const occ = fOcc.value, flav = fFlav.value, size = fSize.value;
  const active = occ || flav || size;
  clearBtn.hidden = !active;

  const items = CONFIG.products.filter((p) => {
    if (occ && p.occasion !== occ) return false;
    if (flav && p.flavourId !== flav) return false;
    // A product offers a size if that size is valid for its (round) shape; two-tier only matches tier2.
    if (size) {
      if (p.quoteOnly) return size === "tier2";
      const offered = CONFIG.sizes.filter((s) => s.shapes.includes("round")).map((s) => s.id).filter((id) => id !== "tier2");
      if (!offered.includes(size)) return false;
    }
    return true;
  });

  grid.innerHTML = "";
  empty.hidden = items.length > 0;
  items.forEach((p) => grid.appendChild(card(p)));
}

function card(p) {
  const a = document.createElement("a");
  a.className = "card";
  a.href = `product.html?id=${p.id}`;
  const media = document.createElement("div");
  media.className = "card-media";
  media.appendChild(cakePhoto(p.frostingId, "Sample photo"));
  a.appendChild(media);
  const price = p.quoteOnly ? `<span class="price">Quote</span>` : `<span class="price"><small>from</small> ${money(p.startingPrice)}</span>`;
  const occ = byId(CONFIG.occasions, p.occasion)?.name || "";
  const body = document.createElement("div");
  body.className = "card-body";
  body.innerHTML = `
    <span class="chip" style="align-self:flex-start">${occ}</span>
    <h3 style="margin-top:0.3rem">${p.name}</h3>
    <p class="muted" style="font-size:0.9rem;margin:0">${p.note}</p>
    <div class="card-meta">${price}<span class="servings">~${p.servings} servings</span></div>`;
  a.appendChild(body);
  return a;
}

render();

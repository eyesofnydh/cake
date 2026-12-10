// ============================================================================
// Collection page: filter the catalogue by occasion, flavour and size.
// ============================================================================

import { CONFIG } from "./config.js";
import { initHeader, productCard, footerHTML } from "./ui.js";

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

const sort = document.getElementById("f-sort");
const params = new URLSearchParams(location.search);
const filters = { occasion: fOcc, flavour: fFlav, size: fSize, sort };
for (const [key, control] of Object.entries(filters)) {
  control.value = params.get(key) || "";
  if (control.selectedIndex === -1) control.selectedIndex = 0;
  control.addEventListener("change", render);
}
let photoView = params.get("view") === "slice" ? "slice" : "whole";
const photoButtons = document.querySelectorAll("[data-photo]");
photoButtons.forEach((button) => button.addEventListener("click", () => { photoView = button.dataset.photo; render(); }));
clearBtn.addEventListener("click", clearFilters);
document.getElementById("empty-clear").addEventListener("click", clearFilters);

function clearFilters() { fOcc.value = ""; fFlav.value = ""; fSize.value = ""; render(); }

function render() {
  const occ = fOcc.value, flav = fFlav.value, size = fSize.value;
  clearBtn.hidden = !(occ || flav || size);
  photoButtons.forEach((b) => b.setAttribute("aria-pressed", String(photoView === b.dataset.photo)));
  const url = new URL(location.href);
  for (const [key, control] of Object.entries(filters)) {
    if (control.value) url.searchParams.set(key, control.value);
    else url.searchParams.delete(key);
  }
  if (photoView === "slice") url.searchParams.set("view", "slice");
  else url.searchParams.delete("view");
  history.replaceState(null, "", url);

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

  if (sort.value === "name") items.sort((a,b) => a.name.localeCompare(b.name));
  if (sort.value === "price") items.sort((a,b) => (a.quoteOnly ? Infinity : a.startingPrice) - (b.quoteOnly ? Infinity : b.startingPrice));
  document.getElementById("result-count").textContent = `${items.length} ${items.length === 1 ? "cake" : "cakes"}`;
  grid.innerHTML = "";
  empty.hidden = items.length > 0;
  items.forEach((p) => grid.appendChild(productCard(p, photoView)));
}

render();

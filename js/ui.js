import { CONFIG, byId, money } from "./config.js";

export function initHeader() {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const links = document.querySelector(".nav-links");
  if (header) {
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && links.classList.contains("open")) {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
    links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => {
      links.classList.remove("open"); toggle.setAttribute("aria-expanded", "false");
    }));
  }
}

export function initReveals() {
  const els = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    els.forEach((e) => e.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: "0px 0px 64px" });
  els.forEach((e) => { e.classList.add("reveal-ready"); io.observe(e); });
}

let toastTimer;
export function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

const imageDescriptions = {
  "berry-celebration": "Cherry-topped pink buttercream cake with piped swags on a blush pedestal",
  "classic-vanilla": "Vanilla buttercream cake with pastel sprinkles, berries and birthday candles",
  "dark-chocolate": "Chocolate ganache drip cake with piped chocolate swirls and raspberries",
  "red-velvet": "Red velvet cake cut to reveal red sponge and cream cheese layers",
  "lemon-dream": "Lemon buttercream cake topped with lemon slices and curd",
  "wedding-tier": "Two-tier ivory cake with piped swags, pearls and sugar bows",
};

export function cakePhoto(productId, sizes = "(max-width: 560px) 100vw, (max-width: 960px) 50vw, 33vw") {
  const img = document.createElement("img");
  img.className = "cake-photo";
  img.width = 640;
  img.height = 427;
  img.loading = "lazy";
  img.decoding = "async";
  img.alt = imageDescriptions[productId];
  img.sizes = sizes;
  img.srcset = `assets/cakes/${productId}-640.webp 640w, assets/cakes/${productId}-1400.webp 1400w`;
  img.src = `assets/cakes/${productId}-640.webp`;
  return img;
}

export function slicePhoto(product) {
  const img = document.createElement("img");
  img.className = "cake-photo";
  img.width = 1200;
  img.height = 800;
  img.loading = "lazy";
  img.decoding = "async";
  img.src = `assets/cakes/slice-${product.slicePhoto}.webp`;
  const sponge = byId(CONFIG.flavours, product.flavourId).name;
  const filling = byId(CONFIG.fillings, product.fillingId).name;
  img.alt = `A slice of ${sponge.toLowerCase()} sponge with ${filling.toLowerCase()} between the layers`;
  return img;
}

export function productCard(product, view = "whole") {
  const card = document.createElement("a");
  card.className = "card";
  card.href = `product.html?id=${product.id}`;
  const occasion = byId(CONFIG.occasions, product.occasion).name;
  const price = product.quoteOnly ? "Quote on request" : `From ${money(product.startingPrice)}`;
  const servings = product.quoteOnly ? `${product.servings} servings` : `${CONFIG.sizes[0].servings}–${Math.max(...CONFIG.sizes.filter((s) => s.id !== "tier2").map((s) => s.servings))} servings`;
  card.innerHTML = `<div class="card-media"><span class="photo-label">${occasion}</span></div>
    <div class="card-body"><div class="card-title"><h3>${product.name}</h3><span class="card-arrow" aria-hidden="true">↗</span></div>
    <p class="muted">${product.note}</p>
    <div class="card-meta"><span class="price">${price}</span><span class="servings">${servings}</span></div></div>`;
  card.firstElementChild.prepend(view === "slice" ? slicePhoto(product) : cakePhoto(product.id));
  return card;
}

/** Shared footer markup, injected so it stays consistent across pages. */
export function footerHTML() {
  const b = CONFIG.bakery;
  return `
  <div class="wrap footer-grid">
    <div>
      <a href="index.html" class="wordmark" aria-label="Cake Plus home"><svg class="icon" aria-hidden="true"><use href="assets/icons.svg#cake"></use></svg><span>Cake<span class="brand-plus">Plus</span></span></a>
      <p class="muted" style="margin-top:0.8rem;max-width:22rem">Small-batch celebration cakes, designed by you and finished by us. Request your design on WhatsApp.</p>
    </div>
    <div>
      <h4>Shop</h4>
      <a href="shop.html">Shop Cakes</a>
      <a href="studio.html">Design My Cake</a>
      <a href="index.html#occasions">By occasion</a>
    </div>
    <div>
      <h4>Visit</h4>
      <a href="index.html#delivery">${b.pickupAddress}</a>
      <a href="index.html#delivery">${b.hours}</a>
      <a href="index.html#delivery">Delivery & pickup</a>
    </div>
    <div>
      <h4>Say hello</h4>
      <a href="#">Instagram</a>
      <a href="#">Facebook</a>
      <a href="index.html#delivery">Allergens & policies</a>
    </div>
  </div>
  <div class="wrap footer-bottom">
    <span>© ${new Date().getFullYear()} ${b.name}. Sample site — example content for design review.</span>
    <span>Made with care · WhatsApp ordering</span>
  </div>`;
}

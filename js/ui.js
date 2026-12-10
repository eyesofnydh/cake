// ============================================================================
// Shared UI behaviours: sticky header, mobile menu, scroll reveals, toast, and
// a CSS "cake photo" generator used for catalogue cards (stands in for the
// bakery's real photography during design review).
// ============================================================================

import { CONFIG, byId } from "./config.js";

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
  }, { threshold: 0.12 });
  els.forEach((e) => io.observe(e));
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

/** Build a stylised CSS "cake photo" for a card, tinted to a frosting id. */
export function cakePhoto(frostingId, tag = "Sample") {
  const f = byId(CONFIG.frostings, frostingId) || CONFIG.frostings[0];
  const base = f.hex;
  const light = shade(base, 32);
  const dark = shade(base, -26);
  const wrap = document.createElement("div");
  wrap.className = "cake-photo";
  wrap.style.background = `radial-gradient(70% 60% at 50% 38%, #fff 0%, var(--ivory-2) 72%, #e5d9c7 100%)`;
  wrap.innerHTML = `
    <div class="plate"></div>
    <div class="pc" style="background:linear-gradient(180deg, ${light} 0%, ${base} 55%, ${dark} 100%)"></div>
    <span class="photo-tag">${tag}</span>`;
  return wrap;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** Shared footer markup, injected so it stays consistent across pages. */
export function footerHTML() {
  const b = CONFIG.bakery;
  return `
  <div class="wrap footer-grid">
    <div>
      <a href="index.html" class="wordmark" style="color:var(--ivory)">Cake<b style="color:#e9a9b9">Plus</b></a>
      <p class="muted" style="margin-top:0.8rem;max-width:22rem">Small-batch celebration cakes, designed by you and finished by us. Request your design on WhatsApp.</p>
    </div>
    <div>
      <h4>Shop</h4>
      <a href="shop.html">Shop Cakes</a>
      <a href="studio.html">Design My Cake</a>
      <a href="shop.html#occasions">By occasion</a>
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

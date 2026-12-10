// ============================================================================
// Shared cake-design state. One object drives the hero, studio, review and the
// WhatsApp message. Persisted to localStorage so a refresh keeps the draft.
// ============================================================================

import { CONFIG, byId, sizesForShape, fillingsForFlavour, placementsForDecoration } from "./config.js";

const KEY = "cakeplus.design.v1";

function defaultDesign() {
  return {
    productName: null,   // set when the draft came from a ready-to-order product
    presetId: null,      // set when a curated preset was applied
    shape: "round",
    sizeId: "s8",
    flavourId: "vanilla",
    fillingId: "buttercream",
    frostingId: "blush",
    finishId: "smooth",
    decorations: [],     // [{ id, placement }]
    message: "",
    date: "",
    fulfilment: "pickup", // 'pickup' | 'delivery'
    deliveryArea: "",
  };
}

const listeners = new Set();
let design = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultDesign();
    const parsed = JSON.parse(raw);
    return { ...defaultDesign(), ...parsed };
  } catch {
    return defaultDesign();
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(design));
  } catch {
    /* storage may be unavailable (private mode) — app still works in memory */
  }
}

/** Current design (read-only copy). */
export function getDesign() {
  return { ...design, decorations: design.decorations.map((d) => ({ ...d })) };
}

/** Subscribe to changes; returns an unsubscribe fn. */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  const snap = getDesign();
  listeners.forEach((fn) => fn(snap));
}

/**
 * Merge a patch into the design, then re-validate so the result is always
 * internally consistent (compatible filling, valid size for shape, legal
 * decoration placements). Returns a list of auto-corrections that were applied
 * so the UI can explain them.
 */
export function update(patch) {
  design = { ...design, ...patch };
  const corrections = reconcile();
  persist();
  notify();
  return corrections;
}

/** Apply a full preset design, preserving message/date/fulfilment. */
export function applyPreset(presetId) {
  const preset = byId(CONFIG.presets, presetId);
  if (!preset) return [];
  const keep = { message: design.message, date: design.date, fulfilment: design.fulfilment, deliveryArea: design.deliveryArea };
  design = {
    ...defaultDesign(),
    ...preset.design,
    decorations: preset.design.decorations.map((d) => ({ ...d })),
    presetId,
    productName: null,
    ...keep,
  };
  reconcile();
  persist();
  notify();
  return [];
}

/** Apply a ready-to-order product as the studio starting point. */
export function applyProduct(productId) {
  const p = byId(CONFIG.products, productId);
  if (!p) return;
  if (p.presetId) {
    applyPreset(p.presetId);
    design.productName = p.name;
  } else {
    design = {
      ...defaultDesign(),
      flavourId: p.flavourId ?? design.flavourId,
      fillingId: p.fillingId ?? design.fillingId,
      frostingId: p.frostingId ?? design.frostingId,
      productName: p.name,
    };
    reconcile();
  }
  persist();
  notify();
}

export function toggleDecoration(id, placement) {
  const idx = design.decorations.findIndex((d) => d.id === id);
  if (idx >= 0) {
    design.decorations.splice(idx, 1);
  } else {
    const allowed = placementsForDecoration(id);
    design.decorations.push({ id, placement: placement || allowed[0] });
  }
  reconcile();
  persist();
  notify();
}

export function setDecorationPlacement(id, placement) {
  const d = design.decorations.find((x) => x.id === id);
  if (d && placementsForDecoration(id).includes(placement)) d.placement = placement;
  persist();
  notify();
}

export function hasDecoration(id) {
  return design.decorations.some((d) => d.id === id);
}

export function reset() {
  design = defaultDesign();
  persist();
  notify();
}

// ----- Validation / reconciliation ------------------------------------------

/**
 * Force internal consistency. Returns an array of human-readable corrections
 * (e.g. "Size changed to 8\" — only round comes in two tiers").
 */
function reconcile() {
  const corrections = [];

  // Shape must be real.
  if (!byId(CONFIG.shapes, design.shape)) design.shape = "round";

  // Size must exist and be offered for the shape.
  const sizeOk = sizesForShape(design.shape).some((s) => s.id === design.sizeId);
  if (!sizeOk) {
    const fallback = sizesForShape(design.shape)[0];
    const before = byId(CONFIG.sizes, design.sizeId);
    design.sizeId = fallback ? fallback.id : "s6";
    if (before) corrections.push(`${before.name} isn't offered as a ${design.shape} cake, so the size changed to ${fallback.name}.`);
  }

  // Flavour must be real.
  if (!byId(CONFIG.flavours, design.flavourId)) design.flavourId = "vanilla";

  // Filling must be compatible with the flavour.
  const fillOk = fillingsForFlavour(design.flavourId).some((f) => f.id === design.fillingId);
  if (!fillOk) {
    const before = byId(CONFIG.fillings, design.fillingId);
    const fallback = fillingsForFlavour(design.flavourId)[0];
    design.fillingId = fallback ? fallback.id : "none";
    if (before) corrections.push(`${before.name} doesn't pair with ${byId(CONFIG.flavours, design.flavourId).name}, so the filling changed to ${byId(CONFIG.fillings, design.fillingId).name}.`);
  }

  // Frosting + finish must be real.
  if (!byId(CONFIG.frostings, design.frostingId)) design.frostingId = "blush";
  if (!byId(CONFIG.finishes, design.finishId)) design.finishId = "smooth";

  // Decorations: valid id + legal placement.
  design.decorations = design.decorations.filter((d) => byId(CONFIG.decorations, d.id));
  design.decorations.forEach((d) => {
    const allowed = placementsForDecoration(d.id);
    if (!allowed.includes(d.placement)) d.placement = allowed[0];
  });

  // Message length.
  if (design.message.length > CONFIG.bakery.messageCharLimit) {
    design.message = design.message.slice(0, CONFIG.bakery.messageCharLimit);
  }

  return corrections;
}

/**
 * Check whether changing shape/size would drop a selected decoration, WITHOUT
 * applying the change. Used to warn before a destructive change.
 */
export function previewShapeChange(nextShape) {
  const nextSizes = sizesForShape(nextShape);
  const sizeDropped = !nextSizes.some((s) => s.id === design.sizeId);
  return { sizeDropped, nextSizeName: nextSizes[0]?.name || "" };
}

// ----- Pricing ---------------------------------------------------------------

/**
 * Compute the estimated total and a line-item breakdown. Two-tier / quote-only
 * products return quoteOnly:true so the UI can mark the total as awaiting a quote.
 */
export function price() {
  const lines = [];
  const size = byId(CONFIG.sizes, design.sizeId);
  const flavour = byId(CONFIG.flavours, design.flavourId);
  const filling = byId(CONFIG.fillings, design.fillingId);
  const finish = byId(CONFIG.finishes, design.finishId);

  let total = 0;
  if (size) { total += size.price; lines.push({ label: size.name, amount: size.price }); }
  if (flavour && flavour.price) { total += flavour.price; lines.push({ label: flavour.name, amount: flavour.price }); }
  if (filling && filling.price) { total += filling.price; lines.push({ label: filling.name, amount: filling.price }); }
  if (finish && finish.price) { total += finish.price; lines.push({ label: finish.name, amount: finish.price }); }

  design.decorations.forEach((d) => {
    const deco = byId(CONFIG.decorations, d.id);
    if (deco && deco.price) { total += deco.price; lines.push({ label: `${deco.name} (${d.placement})`, amount: deco.price }); }
  });

  // Two-tier is quote-only.
  const quoteOnly = design.sizeId === "tier2";

  return { total, lines, quoteOnly };
}

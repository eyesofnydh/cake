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
    pipingId: "match",
    decorations: [],     // [{ id, placement }]
    message: "",
    date: "",
    fulfilment: "pickup", // 'pickup' | 'delivery'
    deliveryArea: "",
  };
}

const listeners = new Set();
let design = load();
reconcile();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const first = CONFIG.presets[0];
      return { ...defaultDesign(), ...structuredClone(first.design), presetId: first.id };
    }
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

function productRecipe(p) {
  const preset = byId(CONFIG.presets, p.presetId);
  const size = CONFIG.sizes.find((s) => s.servings === p.servings);
  const recipe = {
    ...defaultDesign(), ...structuredClone(preset?.design || {}),
    sizeId: size?.id || "s8", flavourId: p.flavourId, fillingId: p.fillingId,
    frostingId: p.frostingId, presetId: p.presetId || null, productName: p.name,
  };
  if (p.id === "wedding-tier") {
    recipe.finishId = "vintage";
    recipe.decorations = [{ id: "pearls", placement: "rim" }, { id: "flowers", placement: "top" }];
  }
  return recipe;
}

/** Apply the catalogue recipe while retaining the customer's order details. */
export function applyProduct(productId) {
  const p = byId(CONFIG.products, productId);
  if (!p) return;
  design = {
    ...productRecipe(p), message: design.message, date: design.date,
    fulfilment: design.fulfilment, deliveryArea: design.deliveryArea,
  };
  reconcile();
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
  if (!byId(CONFIG.frostings, design.pipingId)) design.pipingId = "match";
  if (!byId(CONFIG.finishes, design.finishId)) design.finishId = "smooth";

  // Decorations: valid id + legal placement.
  design.decorations = Array.isArray(design.decorations) ? design.decorations.filter((d) => d && byId(CONFIG.decorations, d.id)) : [];
  design.decorations.forEach((d) => {
    const allowed = placementsForDecoration(d.id);
    if (!allowed.includes(d.placement)) d.placement = allowed[0];
  });

  // Message length.
  if (typeof design.message !== "string") design.message = "";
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

function recipeCharges(d) {
  const charges = new Map();
  const parts = [
    ["size", byId(CONFIG.sizes, d.sizeId)], ["flavour", byId(CONFIG.flavours, d.flavourId)],
    ["filling", byId(CONFIG.fillings, d.fillingId)], ["finish", byId(CONFIG.finishes, d.finishId)],
  ];
  for (const [key, option] of parts) {
    if (option) charges.set(key, { label: option.name, amount: option.price });
  }
  for (const choice of d.decorations) {
    const deco = byId(CONFIG.decorations, choice.id);
    if (deco) charges.set(deco.id, { label: `${deco.name} (${choice.placement})`, amount: deco.price });
  }
  return charges;
}

/** For a catalogue cake the smallest size uses its advertised starting price.
 *  Custom changes are the differences from that recipe at the configured option prices. */
export function price(d = design) {
  const selected = recipeCharges(d);
  const product = CONFIG.products.find((p) => p.name === d.productName);
  let lines;
  if (product) {
    const base = productRecipe(product);
    const smallest = product.quoteOnly ? byId(CONFIG.sizes, "tier2") : sizesForShape(base.shape).find((s) => s.id !== "tier2");
    base.sizeId = smallest.id;
    const included = recipeCharges(base);
    lines = [{ label: `${product.name} · ${smallest.name}`, amount: product.startingPrice }];
    for (const key of new Set([...included.keys(), ...selected.keys()])) {
      const original = included.get(key), current = selected.get(key);
      const delta = (current?.amount || 0) - (original?.amount || 0);
      if (delta) lines.push({ label: current?.label || `Remove ${original.label}`, amount: delta });
    }
  } else {
    lines = [...selected.values()].filter((line) => line.amount);
  }
  return {
    lines, total: lines.reduce((sum, line) => sum + line.amount, 0),
    quoteOnly: d.sizeId === "tier2" || !!product?.quoteOnly,
  };
}

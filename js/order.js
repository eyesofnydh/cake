// ============================================================================
// Order summary + WhatsApp handoff. Builds a human-readable summary from the
// shared design, the prefilled WhatsApp draft, and a copy-to-clipboard fallback.
// ============================================================================

import { CONFIG, byId, money } from "./config.js";
import { price } from "./state.js";

/** Grouped, label→value summary of a design, for the review screen and message. */
export function summarize(design) {
  const shape = byId(CONFIG.shapes, design.shape);
  const size = byId(CONFIG.sizes, design.sizeId);
  const flavour = byId(CONFIG.flavours, design.flavourId);
  const filling = byId(CONFIG.fillings, design.fillingId);
  const frosting = byId(CONFIG.frostings, design.frostingId);
  const finish = byId(CONFIG.finishes, design.finishId);
  const decos = design.decorations.map((d) => {
    const deco = byId(CONFIG.decorations, d.id);
    return deco ? `${deco.name} (${d.placement})` : null;
  }).filter(Boolean);

  const design_rows = [
    design.productName ? ["Based on", design.productName] : (design.presetId ? ["Preset", byId(CONFIG.presets, design.presetId)?.name] : null),
    ["Shape", shape?.name],
    ["Size", size ? `${size.name} · ~${size.servings} servings · ${size.weightKg}kg` : "—"],
    ["Flavour", flavour?.name],
    ["Filling", filling?.name],
    ["Frosting", frosting?.name],
    ["Finish", finish?.name],
    ["Piping colour", byId(CONFIG.frostings, design.pipingId)?.name || "Match frosting"],
    ["Decorations", decos.length ? decos.join(", ") : "None"],
    ["Message on cake", design.message ? `"${design.message}"` : "None"],
  ].filter(Boolean);

  const fulfilment_rows = [
    ["Preferred date", design.date ? formatDate(design.date) : "Not set"],
    ["Fulfilment", design.fulfilment === "delivery" ? "Delivery" : "Pickup"],
    design.fulfilment === "delivery" ? ["Delivery area", design.deliveryArea || "Not set"] : null,
  ].filter(Boolean);

  const { total, quoteOnly } = price(design);
  const priceLabel = quoteOnly ? "Awaiting quote" : `Estimated ${money(total)}`;

  return { design_rows, fulfilment_rows, priceLabel, quoteOnly, total };
}

function formatDate(iso) {
  try {
    return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", year: "numeric", month: "short", day: "numeric" });
  } catch { return iso; }
}

/** Build the plain-text WhatsApp message. */
export function buildMessage(design) {
  const { design_rows, fulfilment_rows, priceLabel } = summarize(design);
  const L = [];
  L.push(`Hi ${CONFIG.bakery.name}! I'd like to request this cake:`);
  L.push("");
  design_rows.forEach(([k, v]) => L.push(`• ${k}: ${v}`));
  L.push("");
  fulfilment_rows.forEach(([k, v]) => L.push(`• ${k}: ${v}`));
  L.push("");
  L.push(`• ${priceLabel}`);
  L.push("");
  L.push("Could you confirm availability, the final price, and any delivery charge? Thank you!");
  return L.join("\n");
}

/** Open the WhatsApp draft to the configured number. Returns the URL used. */
export function openWhatsApp(design) {
  const text = buildMessage(design);
  const num = (CONFIG.bakery.whatsappNumber || "").replace(/[^\d]/g, "");
  const url = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener");
  return url;
}

/** Copy fallback for when WhatsApp cannot open. */
export async function copyOrder(design) {
  const text = buildMessage(design);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Legacy fallback.
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

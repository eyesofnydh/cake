// ============================================================================
// Cake Plus — single source of truth for catalog, pricing, options, and
// bakery configuration. Everything (hero, studio, review, WhatsApp) reads
// from here so labels, prices and compatibility never drift.
//
// NOTE: These are EXAMPLE values for design review. Replace the bakery block,
// prices, photography and the WhatsApp number with bakery-approved values
// before the site goes public.
// ============================================================================

export const CONFIG = {
  bakery: {
    name: "Cake Plus",
    // E.164 without the leading "+". PLACEHOLDER — replace with the real number.
    whatsappNumber: "15551234567",
    pickupAddress: "128 Baker's Lane, Riverside",
    hours: "Tue–Sun · 9am–6pm (closed Mondays)",
    leadTimeDays: 3,
    messageCharLimit: 24,
    deliveryAreas: ["Riverside", "Old Town", "Harbourside", "Greenfield"],
    social: { instagram: "#", facebook: "#" },
    email: "hello@cakeplus.example",
  },

  currency: { symbol: "$", code: "USD" },

  // Named frosting swatches — shared by the hero and the studio.
  frostings: [
    { id: "blush", name: "Raspberry Blush", hex: "#D98BA0" },
    { id: "vanilla", name: "Vanilla Cream", hex: "#F4E9D6" },
    { id: "cocoa", name: "Midnight Cocoa", hex: "#4A2F26" },
    { id: "pistachio", name: "Pistachio", hex: "#BCCB8F" },
    { id: "lavender", name: "Lavender", hex: "#C9B6DD" },
  ],

  shapes: [
    { id: "round", name: "Round" },
    { id: "heart", name: "Heart" },
  ],

  // Only the shapes listed can use a given size.
  sizes: [
    { id: "s6", name: '6" — Small', shapes: ["round", "heart"], servings: 8, weightKg: 1.0, price: 48 },
    { id: "s8", name: '8" — Medium', shapes: ["round", "heart"], servings: 16, weightKg: 1.6, price: 68 },
    { id: "s10", name: '10" — Large', shapes: ["round"], servings: 28, weightKg: 2.4, price: 92 },
    { id: "tier2", name: "Two tier", shapes: ["round"], servings: 45, weightKg: 4.0, price: 160 },
  ],

  flavours: [
    { id: "vanilla", name: "Vanilla bean", price: 0 },
    { id: "chocolate", name: "Dark chocolate", price: 4 },
    { id: "redvelvet", name: "Red velvet", price: 6 },
    { id: "lemon", name: "Lemon", price: 4 },
    { id: "carrot", name: "Carrot & spice", price: 6 },
  ],

  // Each filling lists the flavours it is compatible with.
  fillings: [
    { id: "none", name: "No filling", flavours: ["vanilla", "chocolate", "redvelvet", "lemon", "carrot"], price: 0 },
    { id: "buttercream", name: "Vanilla buttercream", flavours: ["vanilla", "chocolate", "redvelvet", "lemon", "carrot"], price: 6 },
    { id: "ganache", name: "Chocolate ganache", flavours: ["chocolate", "redvelvet"], price: 9 },
    { id: "berry", name: "Berry compote", flavours: ["vanilla", "lemon", "redvelvet"], price: 8 },
    { id: "lemoncurd", name: "Lemon curd", flavours: ["vanilla", "lemon"], price: 8 },
    { id: "creamcheese", name: "Cream cheese", flavours: ["redvelvet", "carrot"], price: 8 },
  ],

  finishes: [
    { id: "smooth", name: "Smooth buttercream", price: 0 },
    { id: "ribbed", name: "Ribbed piping", price: 8 },
    { id: "drip", name: "Chocolate drip", price: 12 },
  ],

  decorations: [
    { id: "berries", name: "Fresh berries", placements: ["top", "rim"], price: 10 },
    { id: "pearls", name: "Sugar pearls", placements: ["rim", "side"], price: 6 },
    { id: "sprinkles", name: "Confetti sprinkles", placements: ["side", "top"], price: 5 },
    { id: "candles", name: "Candles", placements: ["top"], price: 4 },
    { id: "topper", name: "Gold topper", placements: ["top"], price: 14 },
  ],

  placements: [
    { id: "top", name: "Top" },
    { id: "rim", name: "Rim" },
    { id: "side", name: "Side" },
  ],

  // Curated starting designs. Each applies a full set of matching selections.
  presets: [
    {
      id: "berry-blush",
      name: "Berry Blush",
      blurb: "Raspberry buttercream, berry crown, soft and fresh.",
      design: {
        shape: "round", sizeId: "s8", flavourId: "vanilla", fillingId: "berry",
        frostingId: "blush", finishId: "smooth",
        decorations: [{ id: "berries", placement: "top" }, { id: "pearls", placement: "rim" }],
      },
    },
    {
      id: "midnight-cocoa",
      name: "Midnight Cocoa",
      blurb: "Dark chocolate, glossy drip, grown-up and rich.",
      design: {
        shape: "round", sizeId: "s8", flavourId: "chocolate", fillingId: "ganache",
        frostingId: "cocoa", finishId: "drip",
        decorations: [{ id: "berries", placement: "top" }],
      },
    },
    {
      id: "vanilla-confetti",
      name: "Vanilla Confetti",
      blurb: "Playful vanilla with confetti and candles.",
      design: {
        shape: "round", sizeId: "s6", flavourId: "vanilla", fillingId: "buttercream",
        frostingId: "vanilla", finishId: "ribbed",
        decorations: [{ id: "sprinkles", placement: "side" }, { id: "candles", placement: "top" }],
      },
    },
  ],

  occasions: [
    { id: "birthday", name: "Birthdays", accent: "#D98BA0" },
    { id: "anniversary", name: "Anniversaries", accent: "#812B42" },
    { id: "wedding", name: "Weddings", accent: "#C9B6DD" },
    { id: "celebration", name: "Just because", accent: "#BC8F6B" },
  ],

  // Ready-to-order catalogue (best sellers + collection). `customizable` means
  // the design can be represented by the studio, so a studio shortcut is shown.
  products: [
    {
      id: "classic-vanilla", name: "Classic Vanilla", occasion: "birthday",
      flavourId: "vanilla", fillingId: "buttercream", frostingId: "vanilla",
      startingPrice: 68, servings: 16, bestSeller: true, customizable: true,
      presetId: "vanilla-confetti",
      note: "Our everyday favourite — light vanilla sponge, silky buttercream.",
    },
    {
      id: "dark-chocolate", name: "Dark Chocolate Drip", occasion: "celebration",
      flavourId: "chocolate", fillingId: "ganache", frostingId: "cocoa",
      startingPrice: 80, servings: 16, bestSeller: true, customizable: true,
      presetId: "midnight-cocoa",
      note: "Deep chocolate sponge with ganache and a glossy drip.",
    },
    {
      id: "berry-celebration", name: "Berry Celebration", occasion: "anniversary",
      flavourId: "vanilla", fillingId: "berry", frostingId: "blush",
      startingPrice: 74, servings: 16, bestSeller: true, customizable: true,
      presetId: "berry-blush",
      note: "Vanilla sponge layered with berry compote and fresh fruit.",
    },
    {
      id: "red-velvet", name: "Red Velvet", occasion: "anniversary",
      flavourId: "redvelvet", fillingId: "creamcheese", frostingId: "vanilla",
      startingPrice: 78, servings: 16, bestSeller: false, customizable: true,
      note: "Classic red velvet with tangy cream cheese.",
    },
    {
      id: "lemon-dream", name: "Lemon Dream", occasion: "celebration",
      flavourId: "lemon", fillingId: "lemoncurd", frostingId: "vanilla",
      startingPrice: 72, servings: 16, bestSeller: false, customizable: true,
      note: "Zesty lemon sponge with a bright curd centre.",
    },
    {
      id: "wedding-tier", name: "Two-Tier Celebration", occasion: "wedding",
      flavourId: "vanilla", fillingId: "buttercream", frostingId: "vanilla",
      startingPrice: 160, servings: 45, bestSeller: false, customizable: true,
      quoteOnly: true,
      note: "A two-tier centrepiece. Final quote confirmed in chat.",
    },
  ],
};

// ------- Helpers shared across the app ---------------------------------------

export const byId = (list, id) => list.find((x) => x.id === id) || null;

export function money(n) {
  return `${CONFIG.currency.symbol}${Number(n).toFixed(0)}`;
}

/** Sizes available for a given shape. */
export function sizesForShape(shapeId) {
  return CONFIG.sizes.filter((s) => s.shapes.includes(shapeId));
}

/** Fillings compatible with a given flavour. */
export function fillingsForFlavour(flavourId) {
  return CONFIG.fillings.filter((f) => f.flavours.includes(flavourId));
}

/** Placements a decoration supports. */
export function placementsForDecoration(decoId) {
  const d = byId(CONFIG.decorations, decoId);
  return d ? d.placements : [];
}

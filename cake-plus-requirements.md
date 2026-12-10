# Cake Plus website requirements

## Product and launch scope

Build a premium bakery storefront with a signature 3D cake studio. Visitors can explore finished cakes, personalize a design, see the estimated total, and send an order request to Cake Plus on WhatsApp.

The launch experience includes a homepage, a cake collection with product details, the cake studio, delivery and pickup information, and a WhatsApp handoff. The bakery confirms availability, the final quote, and fulfilment in chat. Accounts, card payments, and live inventory are future scope.

### Main customer journeys

| Intent | Flow |
|---|---|
| Design a cake | Homepage hero → try a frosting colour → cake studio with the choice carried over → customize → review → WhatsApp |
| Start with an idea | Occasion tile or curated preset → matching cake collection or prefilled studio → customize → review → WhatsApp |
| Order a ready-to-order cake | Cake collection → product details → size, preferred date, and pickup or delivery → review → WhatsApp |
| Check practical details | Product or studio → delivery, pickup, lead times, or allergen details → return to the same selection |

## Creative direction

**The visual standard is an editorial bakery storefront.** Let full-bleed photography, tactile frosting, believable scale, and deliberate typography carry the design. The hero cake should read as food before it reads as a 3D object.

- Use warm ivory (`#FAF7F1`), cocoa (`#38271F`), and raspberry (`#812B42`) as starting brand tokens. Use muted blush for occasional section backgrounds. Verify text and control contrast on final combinations.
- Pair an expressive serif such as DM Serif Text with a clean sans-serif such as DM Sans. Use large display typography for the hero and consistent, understated type for prices, options, and instructions.
- Use a restrained navigation bar, generous spacing, and varied section compositions. Give the hero and photography enough room to breathe. Reserve prominent cards and borders for interactive choices and essential grouping.
- Use bakery-approved photography for product listings and the gallery. Capture a three-quarter view, a close-up, and a cut slice where available. Keep lighting and colour grading consistent.
- Make states visually distinct. Selected options have a visible indicator, unavailable options explain why, and every action has a focus state. Never rely solely on a colour change to indicate selection.

## Homepage and catalog

| Section | Required content and interactions |
|---|---|
| Header | Cake Plus wordmark, visible links to Shop Cakes, Design My Cake, and Delivery & Pickup. Provide an accessible mobile menu. Keep the primary order route easy to reach as users scroll. |
| Hero | Headline **Make it yours.** Supporting line **Rotate your cake in 3D, pick your frosting, add decorations and a personal message, then send your design on WhatsApp.** Primary CTA **Design My Cake**. Secondary CTA **Shop Cakes**. Feature one large cake with a quiet studio backdrop, a shallow display surface, and soft contact shadows. |
| Hero interaction | Offer three named frosting swatches and a rotate control. Drag horizontally to orbit. Selecting a swatch updates the cake and carries that choice into the studio. Show a short drag hint beside the controls. |
| Shop by occasion | Use real cake images for Birthdays, Anniversaries, Weddings, and other bakery-approved occasions. Each tile opens a relevant collection or declared preset. |
| Best sellers | Show real product photos, the cake name, starting price or quote status, and size or servings. Each card opens a product detail view. |
| Studio feature | Introduce 2–3 curated designs and let visitors open one directly in the studio. Show what changes, such as frosting, finish, and decorations. |
| Gallery and reviews | Present finished cakes the bakery has made. Use approved reviews only where available. Provide keyboard-accessible gallery navigation if photos open in a lightbox. |
| Delivery and pickup | Make service areas, order lead times, pickup location and hours, storage, and allergen information easy to find. |
| Footer | Repeat the shopping and design paths. Include approved contact details, hours, social links, and policies. |

**Collection page.** Provide filters for occasion, flavour, and size as supported by the catalog. Make active filters easy to clear. Show a useful empty state and an available route to the studio.

**Product detail.** Show the cake exterior and a slice photo when available, flavour and filling, servings, available sizes, price or quote status, allergens, and lead time. Offer a WhatsApp request for the selected cake. Offer a studio shortcut only when the design can be represented by the customizer.

## 3D cake studio

### Layout and controls

On desktop, keep a large preview visible alongside the options. On mobile, keep the preview prominent near the current step and use a compact sticky price and action bar. The bar must stay clear of the on-screen keyboard and must not hide fields or the review button.

| Control | Requirement |
|---|---|
| Starting suggestions | Offer a small, curated set such as **Berry Blush**, **Midnight Cocoa**, and **Vanilla Confetti**. Each one displays the actual preset design and applies its matching selections. Preserve the customer's message, date, and fulfilment choice when a preset changes the design. |
| Shape and size | Start with round and heart if the bakery supports both. Show weight, servings, price difference, and only the sizes available for the selected shape. Changing either option updates the visible geometry and keeps the camera framed. |
| Flavour and filling | Offer bakery-approved choices and compatible fillings. Update the summary and pricing. Use a real cut-slice photo or a flavour note if the interior is not represented in the 3D model. |
| Frosting | Give every swatch a name and visible selection state. Colour changes blend while the viewing angle stays put. |
| Finish | Include bakery-approved finishes such as smooth buttercream, ribbed piping, and chocolate drip. Match each finish to its material or geometry. |
| Decorations | Let customers add, combine, and remove supported decorations such as berries, sugar pearls, sprinkles, candles, and toppers. Offer approved placements such as rim, side, or top where the bakery can fulfil them. Each option updates the preview, summary, and price. |
| Personal message | Preview the text on the cake or plaque as the customer types. Show the bakery's character limit. Respect the selected shape and decorations when laying out the message. Confirm supported scripts before presenting them as available. |
| Date and fulfilment | Prompt for a preferred date and pickup or delivery. Apply the bakery's lead-time rules when configured. For delivery, ask for an area or PIN code if needed to assess coverage. |
| Review | Show a preview and every selection grouped by design and fulfilment. Display the estimated price or mark the total as awaiting a quote. Allow editing individual items without losing other choices. |

Use four visible steps: **Cake base → Style and message → Date and fulfilment → Review**. Allow back navigation without losing selections. Keep a local draft of the cake design across refreshes and provide a **Start over** action. Make incompatible options unavailable with a short reason. If changing the shape or size would remove a selected decoration, identify the conflict before applying the change.

### Model and asset requirements

- Use a production-quality 3D asset, ideally a bakery-approved GLB or glTF. Provide round and heart geometry for the supported shapes. Match the cake's proportions to the bakery's actual cakes.
- Author separate material or mesh regions for frosting, board, drip, plaque, and decorations. Keep toppings as reusable meshes or instances so customers can toggle them without reloading the whole cake.
- Use believable buttercream texture, rounded edges, soft studio lighting, and grounded shadows. Model decorations with visible shape and texture up close. Avoid a flat cylinder with a uniform surface and sticker-like toppings.
- Create an asset for each supported finish and approved decoration placement. Use attachment points or placement data to keep decorations aligned when shape or size changes. Keep the message clear of other elements.
- Export a matching poster frame for the hero and still views for supported configurations. If a fallback cannot render an option combination, show a representative still with a precise text summary of the chosen design.
- Use the same default pose, scale, and lighting family in the hero and studio. Keep framing stable during colour changes, and refit gently when shape or size changes.

## Motion and interaction

These timings are design starting points. Tune them against a recognizable sense of weight and responsive controls.

| Interaction | Behaviour |
|---|---|
| First paint | Show the headline, hero poster, and CTA immediately. Replace the poster once the interactive model has rendered in its matching pose. Avoid a blank stage or disruptive loader. |
| Intro turn | On an eligible device, make one gentle partial turn over roughly 1.2–1.8 seconds after the model appears. Stop when the visitor selects an option or touches the cake. |
| Manual orbit | Support horizontal drag, rotate buttons, and keyboard interaction. Use light damping and bounded camera movement. Keep vertical swipes available for page scroll on touchscreens. Provide a reset view in the studio. |
| Frosting and finish | Blend colour in roughly 180–250 ms. Crossfade finish changes if ready. Provide feedback for assets that are loading while holding the previous visual. |
| Decorations | Add or remove individual elements with a short fade or settle. Keep the cake and camera anchored. |
| Scrolling | Use native scrolling. Use spacing, background changes, and image crops to connect the sections. Apply small, one-time reveals where they support the hierarchy. Keep content visible if motion or scripts are unavailable. |
| Studio steps | Transition the controls only, around 150–220 ms. Preserve the preview, the selections, and a predictable focus position. Bring focus to the new step heading after a deliberate step change. |
| Reduced motion | Start with a still cake. Let customers rotate on request with immediate changes or simple fades. Respect the device setting for the rest of the site. |

## WhatsApp ordering

- Use **Send order request on WhatsApp** as the final action. Open a draft directed to the configured bakery number. The customer sends the message themselves.
- The prefilled message includes the product or preset name where applicable, shape, size, servings, flavour, filling, frosting, finish, decorations and placements, cake message, preferred date, fulfilment method, delivery area if entered, and estimated total or quote status.
- Make clear before handoff that the bakery will confirm availability, final price, and any delivery charge in chat. Treat the requested date as a preference unless the bakery provides confirmed availability data.
- Keep the filled-out design available on return. Offer **Copy order details** as a fallback if WhatsApp cannot open. Display a confirmed order state only when there is an actual confirmation.
- Store the recipient, pricing, lead times, and supported options in editable configuration. Example values may be used for design review. Use bakery-approved values and the correct recipient when making the experience public.

## Implementation and quality requirements

- Keep a single design state across the hero, studio, preview, review, and WhatsApp message. Use one catalog for option labels, prices, modifiers, and compatibility.
- A viable implementation is a web app with a Three.js renderer and optimized GLB models. Keep rendering separate from catalog and ordering logic so the ordering flow also works with a still preview.
- Load the 3D viewer after essential content. Compress meshes and textures, cache static assets, and pause rendering when the cake is idle or offscreen. Test the fallback with WebGL unavailable and when a model request fails.
- Make pages responsive from 320 px up. Test on a mid-range Android phone, iOS Safari, and desktop Chromium, Firefox, and Safari. Check portrait orientation, slow network, focus order, and layout with the mobile keyboard open.
- Use accessible labels, native form controls where appropriate, logical keyboard order, visible focus, text error messages, and descriptive image alt text. Give the order flow a text equivalent to the 3D design. Provide key touch targets around 44 px.
- Give the homepage, catalog, and products descriptive titles and metadata. Add real share images and clean product URLs. Track studio starts, step completion, and clicks to WhatsApp if analytics are configured. Keep customer-entered messages and delivery details out of analytics.

## Content Cake Plus must supply

- Brand logo, preferred colours, approved copy, photography, and product names.
- Model references or baked samples showing proportions, finishes, and decorations.
- Menu, sizes and servings, flavour and filling combinations, dietary and allergen details, prices, and configuration constraints.
- Delivery areas, pickup address and hours, lead times, order policies, and the WhatsApp number.

## Acceptance checklist

- [ ] The hero looks finished before 3D loads. The model, lighting, and materials hold up from multiple angles.
- [ ] Choose a frosting in the hero, enter the studio, and see that same frosting applied.
- [ ] Every displayed shape, size, finish, decoration, and message change appears in the preview where visually applicable. The price and order review update from the same selections.
- [ ] Choose a preset, change its options, move forward and back, refresh, and confirm the expected design survives.
- [ ] Try incompatible options and an unavailable or invalid date. The relevant control gives a clear reason and workable next action.
- [ ] Complete both the ready-to-order and custom cake journeys. Inspect the WhatsApp draft for the correct recipient, text, price status, and date. Check the copy fallback.
- [ ] Complete the flow on a phone, with a keyboard, with reduced motion enabled, and with 3D disabled.
- [ ] Verify that the public site uses approved product content, order rules, and bakery contact information.

## Build order

1. Approve the visual direction, customer journeys, bakery catalog, and customization rules.
2. Validate one production-quality cake with colour, finish, topping, and message changes on desktop and mobile.
3. Build the homepage, catalog, and studio around the shared state and WhatsApp handoff.
4. Add final assets and refine motion after the complete order flow works.
5. Run the acceptance checklist before handoff.

# Cake Plus

A premium bakery storefront with a 3D cake studio. Visitors explore cakes,
personalise a design in 3D, see an estimated total, and send the order to the
bakery on WhatsApp. Built as a static site with ES modules, locally bundled Three.js and local fonts.

## Run

It's plain HTML/CSS/JS with ES modules, so it must be served over HTTP (not
opened as a `file://` URL). From this folder:

```bash
python -m http.server 5173
# then open http://localhost:5173
```

or

```bash
npx serve .
```

## Structure

```
index.html      Homepage — hero 3D cake + frosting swatches, catalogue sections
shop.html       Collection — whole and slice photos, filters and sorting
product.html    Product detail — gallery, sizing, estimate and studio handoff
studio.html     3D cake studio — 4-step design flow
assets/         Responsive WebP cake imagery, fonts, icons and Three.js
css/            styles.css (site) + studio.css (studio layout)
js/
  config.js     Single catalogue: options, prices, compatibility, bakery config
  state.js      Shared design state + pricing + validation + localStorage
  cake3d.js     Three.js cake engine (round/heart, finishes, decorations, message)
  slice3d.js    Layered slice made from the selected sponge, filling and icing
  order.js      Review summary + WhatsApp message + copy fallback
  ui.js         Header, reveals, toast, responsive cake images and catalogue cards
  home.js / shop.js / product.js / studio.js   Per-page controllers
```

## Before going public

Everything in `js/config.js` is **example content for design review**. Replace:

- `bakery.whatsappNumber` — the real number (E.164, no `+`)
- bakery address, hours, delivery areas, lead time, allergens
- prices, sizes, flavour/filling combinations and compatibility
- photography — the catalogue uses AI-generated sample images. Replace them
  with bakery-approved photos for launch. Ideally also supply a production GLB/glTF cake to
  replace the procedural model in `cake3d.js`.

## Notes

- One shared design state drives the hero, studio, review and WhatsApp message.
- The 3D viewer is fully separable: if WebGL is unavailable or a build fails,
  the ordering flow still works with a still image and a text summary.
- Respects `prefers-reduced-motion`; keyboard-operable throughout; responsive
  from 320px with a sticky price/action bar on mobile.

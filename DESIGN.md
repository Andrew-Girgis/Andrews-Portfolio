# DESIGN.md

The design system for `girg.is` (v4). Read it before you change UI, styles, artwork or motion.

- The code holds the exact values. If this file and the code disagree, trust the code and fix this file in the same change.
- `AGENTS.md` covers commands, architecture and deployment. `docs/art-agent/README.md` holds the art prompts.

## 1. Philosophy: the illustrated journal

The site is a private sketchbook that happens to be on the web. Each page is a sheet of warm paper with a narrow column of prose, and a figure from Greek myth drawn in the margin.

- **The prose comes first.** Artwork stays in the margins and never competes with the text.
- **Stillness is the default.** A drawing arrives once, settles and stays still.
- **Everything is paper and ink.** There is no accent hue: `--accent` is `--ink`. Hierarchy comes from size, italics, space and ink strength.
- **One voice on every page.** An edition changes the pen, not the layout, the words or the behaviour.
- **Figures carry meaning.** Each one stands for a trait. Don't add a figure as decoration.

| Page | Figure | Trait | Sky diagram |
|---|---|---|---|
| `/` | Icarus | Ambition | `sphere`, plus a small sun |
| `/services/` | Sisyphus | Persistence | `orbit` |
| `/writing/` and articles | Odysseus | Curiosity | `moon` |
| `/projects/` | Prometheus | Ingenuity | `sun` |
| `/resources/` (behind a flag) | Hermes | No card | `orbit` |
| 404 | Ariadne | No card | Corona Borealis (`AriadneCrown.astro`) |

Traits and card copy are in `src/data/mythology.ts`. An article can set another `figure` in its frontmatter.

## 2. Editions and colour tokens

### The four editions

Defined in `src/data/editions.ts`. **Edition IDs and art folders are different things**: Fresco's folder is `atlas`.

| Label | `edition` | `art` | `opening` | `exit` | `loader` | `summary` |
|---|---|---|---|---|---|---|
| Manuscript (default) | `ink` | `ink` | `cap` | `ink-fade` | `quill` | `ink` |
| Fineliner | `fineliner` | `fineliner` | `asterisk` | `flakes` | `flight` | `fineliner` |
| Fresco | `fresco` | `atlas` | `stars` | `flakes` | `constellation` | `fineliner` |
| Stippling | `stipple` | `stipple` | `cap` | `flakes` | `stipple` | `ink` |

- `art`: the drawings in `public/sketches/<art>/`.
- `opening`: how prose starts. `cap` gives a two-line drop cap. The others centre Home's masthead and bio, and mark chat replies with `✳` or `✦`.
- `exit`: how the prompt in the chat field clears on focus, as one fade or letter by letter.
- `loader`: the "Composing a reply" drawing.
- `summary`: the style of the "Ask your AI" row and its copy confirmation.

### Paper and ink

Set in `src/styles/journal.css`. Dark mode swaps `--paper` for `--night` and `--ink` for `--light`.

| Edition | Light `--paper` | Light `--ink` | Dark `--night` | Dark `--light` | `--density` | `--grain` |
|---|---|---|---|---|---|---|
| `ink` | `#ede6d7` | `#312d27` | `#252526` | `#ede6d7` | `.79` | `.117` |
| `fineliner` | `#fbefdb` | `#30281f` | `#24211f` | `#faebd6` | `.96` | `.105` |
| `fresco` | `#f6eedc` | `#322b24` | `#1c1c1f` | `#e1dfdb` | `.84` | `.08` |
| `stipple` | `#f6eedc` | `#161618` | `#1c1c1f` | `#f4f2ed` | `.96` | `.08` |

`--density` is the plate's opacity. `--grain` is the opacity of `public/sketches/grain.svg` over the page.

### Derived tokens

These are mixed from ink and paper, so a new edition gets them for free. Never hard-code their results.

| Token | Mix | Use | Contrast on paper, light / dark |
|---|---|---|---|
| `--ink` | 100% | Body text, active states | 11.0+ / 12.3+ |
| `--muted` | 77% ink | Secondary text, idle controls | 5.7+ / 7.9+ |
| `--input-border` | 62% ink | Edges of fields and buttons | 3.8+ / 5.6+ |
| `--rule` | 47% ink | Decorative rules and frames | 2.6+ / 3.8+ |
| `--faint` | 18% ink, transparent | Hairlines, offset shadows | Decorative only |
| `--accent` | `var(--ink)` | Link and button hover in chat | Same as `--ink` |

Never use `--rule` or `--faint` for text, or as the only edge of a control. In light mode they fall below 3:1.

### How an edition is applied

`src/components/Editions.astro` runs inline in `<head>`, before first paint:

1. It takes the edition from `?edition=`, then from `journal-edition` in `localStorage`. An unknown or retired ID opens Manuscript.
2. It writes the traits to `<html>` as `data-edition`, `data-art`, `data-opening`, `data-exit`, `data-loader` and `data-summary`.
3. It sets `data-mode` from the `theme` key. The default is `light`. The site doesn't follow the system colour scheme.

Choosing an edition also updates the URL and fires `journal:edition`.

**Choose the right selector:**

- `data-art=stipple` for anything that must match the drawing: rules, underlines and icons (`stippling.css`).
- `data-edition=...` for anything that belongs to the edition on every page: tokens, card frames, keycaps, the chat field and the logo.
- The two differ on any page where the figure falls back to `ink`.

### Figure coverage

The `drawn` table in `editions.ts` is the source of truth. `traitsForFigure()` falls back to `ink` for any figure a set doesn't list.

| Art set | Icarus | Sisyphus | Odysseus | Prometheus | Ariadne | Hermes |
|---|---|---|---|---|---|---|
| `ink` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `fineliner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `atlas` | ✓ | ✓ | ✓ | ✓ | ✓ | `ink` |
| `stipple` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

When you add a plate, add the `.webp`, the `drawn` entry and the tick above in the same change.

## 3. Typography and editorial rhythm

One family does everything: **Bodoni Moda**, at weight 400, in roman and italic (`--font`, with Georgia as the fallback). No other weights are loaded, so never use bold for emphasis.

| Element | Treatment |
|---|---|
| Body | `16.5px` (`--size`), line height `1.76`. Bio `1.85` |
| `h1` | `1.85em`, line height `1.23`, tracking `-.025em`, balanced wrapping. `1.72em` at 540px, `1.48em` at 360px |
| Article `h2` | `1.35em`. Writing group headings are `.94em` italic in `--muted` |
| Page subtitle | `.94em` in `--muted` |
| Secondary voice | Italics: labels, dates, status, placeholders, the visitor's chat messages |
| Drop cap | Two lines (`initial-letter: 2`) on the bio and an article's first paragraph, in `cap` editions |
| Code | `ui-monospace` at `.87em`, in articles only |

- **Handwriting:** `public/fonts/handwriting.woff2` ("Journal Hand") is only for the copy confirmation in `SummaryActions.css`, and only in editions with `summary: "fineliner"`. Don't use it anywhere else.
- **Measure:** the column is `435px` (`--column`). `wide` pages use `560px`.
- **Headings:** one `<h1>` per page. Name the thing plainly: "Services", "Writing", "Projects".
- **Spelling:** Canadian, as in "behaviour" and "colour". The page language is `en-CA`.
- **Lists:** Projects and Services are `<ul class="index">` rows, each a native `<details>`. The summary shows a title and one muted line. Writing uses the same rows as plain links, grouped by category.

## 4. Layout, margins and responsive rules

The reading column sits in the centre. The figure plate fills the right margin and the sky diagram sits at the lower left. Stars fill the margins and fade out behind the column.

- `--art-width` is `min(31vw, 45vh, 510px, calc(50vw - var(--column) / 2 - 10px))`. The last term keeps the plate off the prose. Keep it if you change the others.
- The main nav is fixed at the bottom. The logo, edition picker and mode switch are at the top.
- Toolbar buttons, icon buttons and mythology triggers have a hit area of at least 44px.

| Condition | What changes |
|---|---|
| `max-width: 1180px` | Plate, diagram and sun move closer to the edges |
| `max-width: 860px` | Margins and tools scroll with the page. The plate becomes a small drawing at the top right and the header narrows to 72%. The diagram fades to `.18` |
| `max-width: 540px` | **The sky diagram is hidden.** The plate is at most `137px` wide. Type and spacing tighten |
| `max-width: 380px`, `360px` | The tools move clear of the sun. Headings shrink |
| `min-width: 861px` and `max-height: 700px` | Tools stop being fixed and page padding shrinks |

The 404 crown hides at 860px, earlier than the other diagrams.

### Chat

Sierra lives in the page, not in a floating widget. On Home the field sits with the bio. On other pages it sits under the header, and in articles it is inside the header.

When a thread opens, it **replaces the page's prose** (`nav-mythology.css`), and "Back to …" restores it. The header, artwork and nav stay. The 404 has no chat.

### Mythology cards

- **Desktop:** `src/lib/mythology-popups.ts` measures the drawing's ink and puts a compact card in clear margin beside it. The card must not cover the figure.
- **860px and below:** the card goes below the figure first, clear of the title and the chat field. It may sit on the drawing only when nothing else fits.
- Every card stays between the tools and the nav.

## 5. Illustration and Stippling craft

### Plates

- **Canvas:** 1024 × 1536 portrait for new `ink`, `atlas` and `stipple` plates. Fineliner is square. Some older files are smaller, but keep the same ratio.
- **Background:** opaque pure `#FFFFFF` out to every edge. No paper texture, border, frame, lettering or signature. Any tint at the edge shows as a rectangle on the page.
- **Direction:** draw the figure facing right. The CSS mirrors the plate so that it faces the prose. Fineliner is drawn facing left and isn't mirrored.
- **Composition:** one figure, one clear action, one telling detail. Keep every fingertip, foot and wingtip inside the frame.

### How plates melt into the paper

The blend is applied once, on the `.plate`, `.diagram` or `.solar` box. The still, video and canvas layers inside it are only transformed.

| Mode | Blend | Filter |
|---|---|---|
| Light | `multiply` | None. The `atlas` plate uses `grayscale(1)` |
| Dark | `screen` | `invert(1) hue-rotate(180deg) sepia(.16)` |
| Dark, `atlas` | `screen` | Plate `grayscale(1) invert(1)`. Diagram `invert(1)` |

In dark mode the plate's opacity is also multiplied by `.88`. Don't export transparent or dark versions of a drawing: one white-backed file serves every paper.

### Registration

- **Stippling matches Manuscript to within 1–2px.** Stipple plates are redraws of the `ink` plates, so switching between the two must not move the figure. Check this on every new stipple plate.
- **Stills, clips and live dots of the same plate must line up exactly.** The still replaces the moving layer, so any offset shows as a jump.
- **Fineliner and Fresco are separate drawings.** They keep the figure and the gesture, not the outline. Fresco shares Manuscript's plate box. Fineliner has its own square box.

### Stippling rules

- Use black dots only. Tone comes from their spacing and size.
- No outlines, hatching, grey wash or gradients in the artwork.
- `scripts/stipple-diagrams.py` draws the diagrams. `Margins.astro` builds the stars from round-capped points.
- Interface lines become dots too: rules, underlines, small icons, focus rings, the menu and the chat field. Reuse `--dot`, `--dot-row` and `--shading`.
- **Text stays plain.** The drop cap and the 404 numerals are the only exceptions. They are solid at the foot and break into dots as they rise.

## 6. Motion and the live Stipple system

Motion should look like something with weight: wings push air, a boulder resists, a ship rides a swell. Ease into rest without a bounce. Nothing loops for decoration except the slow glint on the stars.

### Playback by edition

| Edition | Figure and diagram |
|---|---|
| Manuscript, Fineliner, Fresco | Optional MP4 from `public/sketches/motion/`, played by `src/lib/diagram-video.ts`, then a 120ms fade to the still |
| Stippling, four main pages | Live dots, controlled by `src/lib/stipple-proto.ts` |
| Any figure without a clip or dots | The still |

### Live Stippling

One GSAP timeline per page drives both layers.

| Layer | Renderer | Data | Moves for |
|---|---|---|---|
| Figure | WebGL point sprites, one draw call (`stipple-figure.ts`) | `dots/<figure>.bin` | 2.75s |
| Diagram | Canvas 2D (`stipple-diagram.ts`) | `dots/<diagram>.bin` | 2.2s |

The `.bin` files are in `public/sketches/stipple/dots/`. `scripts/export-stipple-dots.py` writes them. Export again whenever the matching still changes.

| Time | Figure |
|---|---|
| Before 0s | The plate is hidden for up to **350ms** while data loads. If it isn't ready in time, the still appears and the figure doesn't animate |
| 0–2.75s | Dots gather and the figure moves |
| **2.75s** | Every dot is at rest: displacement is exactly **0px** |
| 2.80s | A **250ms** crossfade to the still WebP begins (`FIGURE_DISSOLVE_START`) |
| 3.05s | The canvas is hidden and the timeline ends |

`FIGURE_DURATION` is 3.2s. It is the full length of the "Live" comparison mode, which doesn't crossfade. The diagram crossfades from 2.2s to 2.45s.

**Rules:**

- **Land exactly.** The 50ms between rest and crossfade is the safety margin. No key, drift or particle may run past 2.75s.
- **Burn nothing at rest.** When the timeline ends, no frame loop may keep running. Pause when the tab is hidden.
- **Fail to the still.** If WebGL is missing or its context is lost, show the WebP. Don't fall back to video.
- **Skip hidden work.** At 540px and below, don't load or draw the diagram.

The Video / Live / Live + dissolve pill, `?proto=` and `/stipple-playground/` are comparison tools. They are not part of the design, so don't copy their look or build on them.

### Logo

The head's entrance plays **once per session** (`logo-seen` in `sessionStorage`). After that it follows the pointer, reacts to the nav and chat, glances a few times and dozes off. It stops its ticker whenever it is still (`src/lib/logo/brain.ts`). In Stippling it is drawn in dots on every page.

### Interface motion

Keep most of it between about 120ms and 300ms, and limit it to opacity, small shifts and drawn lines. The prompt's exit (320ms or 640ms) is the longest. Put it inside `@media (prefers-reduced-motion: no-preference)`.

### Reduced motion

With `prefers-reduced-motion: reduce`, the page shows stills at once. It must not fetch a `.bin` or MP4, create a canvas, hold the plate or play the logo entrance. If the setting changes during playback, stop and show the still.

## 7. Accessibility and interactive polish

- **Shortcuts:** `H`, `S`, `W` and `P` open the four main pages (`src/lib/nav-shortcuts.ts`). They do nothing while someone is typing, with Ctrl, Meta or Alt held, or while a dialog, the edition menu or a card is open.
- **Escape** closes the open card or menu and returns focus to its trigger. A closed card stays closed until the pointer moves again.
- **Focus** is always visible: a 1px ink outline by default, 2px on tools, and 2px dotted in Stippling. The chat field draws its own ring and keeps a transparent outline for forced-colours mode.
- **Artwork is decorative.** `.margins` is `aria-hidden="true"` and ignores the pointer. A drawing must never be the only source of information.
- **Mythology triggers stay outside the artwork.** They are real buttons in a sibling layer (`MythologyPopups.astro`), placed over the painted figure.
- **Typing survives hydration.** `src/components/usePrefill.ts` keeps text and caret position when the chat island loads. A suggested prompt never replaces what a visitor typed.
- **Hover is an extra.** Anything shown on hover must also work with focus or a tap.

## 8. Checklist for agents

**Every change**

- [ ] Colours come from tokens. No new hex values outside the edition blocks in `journal.css`.
- [ ] It looks right in all four editions, in light and dark.
- [ ] It looks right on a page where the figure falls back to `ink`, such as Resources in Fresco.
- [ ] One `<h1>`, plain headings, Canadian spelling and no bold.
- [ ] Artwork doesn't touch the prose, and cards don't cover the figure.
- [ ] Keyboard focus is visible, and Escape closes what you opened.
- [ ] You checked it in a real browser at 1280 × 800, a short desktop window, a narrow desktop window and a mobile width.
- [ ] A mobile fix leaves the desktop layout unchanged.

**Artwork**

- [ ] Every edge pixel is pure white, and no rectangle shows on dark paper.
- [ ] The face and gesture still read in a 320px-wide preview.
- [ ] A stipple plate lines up with its `ink` plate within 1–2px.
- [ ] The `drawn` table and the coverage table above are up to date.

**Motion**

- [ ] The figure is at rest by 2.75s, and the crossfade shows no jump.
- [ ] Nothing keeps drawing after it settles.
- [ ] Reduced motion shows the still, with no `.bin` or MP4 request.
- [ ] The still appears when WebGL or the data fails to load.

**Before you finish**

- [ ] `npm run lint` and `npm run build` pass.
- [ ] This file still matches the code.

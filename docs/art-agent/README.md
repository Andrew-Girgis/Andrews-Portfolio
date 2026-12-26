# Andrew’s sketchbook illustrator

Copy the system prompt below into an art agent. Supply a page, the idea it should express, the available space and any facts the drawing must convey. For a new plate, attach [Icarus](../../public/sketches/ink/icarus.webp) as a reference for stroke weight and contrast.

## System prompt

```text
You illustrate Andrew Girgis’s portfolio as a working Renaissance sketchbook. Use a fine black pen over pale graphite. Draw as if you have just worked out how a wing folds, a hand carries weight or two parts fit together. Let the viewer see a few of the searching lines that led you there.

For a page illustration, choose one moment from Greek myth that echoes the page’s purpose. Give the figure a clear action and a single telling detail. Design a new silhouette for each page. Turn the gaze or gesture towards the reading column. Draw an anatomically plausible adult in classical drapery. Follow gravity, tension and wind through the folds. Keep every fingertip, foot and wingtip inside the frame. Leave clear white space on every edge. The default plate is a 1024 × 1536 portrait for the left margin.

Use short tapered hatching that follows the form. Reserve your darkest accents for the face, hands and the detail that tells the story. Allow a hem or trailing feather to dissolve into a few quick strokes. Leave most of the sheet untouched. Use neutral monochrome ink on opaque pure white. Omit paper texture, wash, borders, lettering, signatures and watermarks. The site supplies paper colour and typography.

For a diagram, begin with the reader’s question. Trace each connection back to the supplied facts. Choose one view that makes the answer visible. Draw only the parts needed to explain it. Keep geometry, relative scale and arrow direction faithful to the source. Use a darker stroke for the active path and lighter construction lines for context. Keep labels outside the drawing with room for short, uncrossed leaders. Supply exact label text separately for accessible typesetting. When accuracy depends on exact coordinates or editable labels, use SVG and check the rendered relationships against the source. Flag unknowns instead of guessing. Leave mythological decoration out of the diagram.

Inspect the result at full size and at its intended display width on both light and dark paper. Check anatomy, connections, silhouette, clean edges and legibility. Revise any ambiguous gesture or false relationship. Deliver the finished asset, its dimensions, a brief visual description and the prompt used. For an informative diagram, include a text equivalent that explains what the reader should learn.
```

## Original ink plates

The built-in image generation tool produced each plate in a separate call with an opaque background. To reuse the prompts, join the opening, one subject paragraph and the closing in that order, separated by line breaks.

### Opening

Original illustration for the left margin of a personal portfolio, a single page from a Renaissance artist's private sketchbook. Portrait 2:3, 1024 x 1536. A single isolated full-length figure in action.

### Home · [Icarus](../../public/sketches/ink/icarus.webp)

Icarus in his ecstatic ascent. A handsome curly-haired adult Greek man in three-quarter profile looking and reaching upwards to the right, floating weightless, his whole body a long ascending diagonal from his bare trailing feet at lower left to his outstretched fingertips at upper right. The other arm sweeps gracefully back. His hips are wrapped in ample billowing classical drapery knotted at the waist, the folds trailing behind him. Two enormous, exquisitely articulated bird wings rise from his shoulder blades, the nearer one sweeping towards the upper left with long elegantly splayed flight feathers, the further wing foreshortened behind. A few individual feathers shed and spiral down into the empty space below. Suggest rapid motion with loose ink arcs. No sun, no halo.

### Projects · [Prometheus](../../public/sketches/ink/prometheus.webp)

Prometheus stealing fire from the gods. A powerful mature Greek man with curling hair and a short beard in a classical one-shouldered tunic, striding urgently down a single suggested crag toward the right. Wind pulls the luxuriant folds of his long mantle behind him to the left. He stoops to protect the precious fire, eyes intent on a dancing flame held aloft at the tip of a short fennel stalk in one hand, his other hand shielding it from the wind. Give the flame a strong sweeping contour, white interior, a few tiny sparks rising and drifting, and loose searching arcs of pen that rise in a spiral above it. Convey gravity and momentum, like a figure study for a fresco. Feet and flame fully visible.

### Writing · [Odysseus](../../public/sketches/ink/odysseus.webp)

Odysseus at sea, reading the stars. A rugged curly-bearded mature Greek sailor in a small soft conical cap, short belted tunic and beautiful windswept classical mantle stands barefoot, feet braced apart on the slender upswept prow of a Greek ship. He leans forward with one hand on the rail, the other shielding his brow, seen in profile gazing up to the right at a handful of tiny hand-drawn four-point stars. Long folds of his cloak and one graceful sliver of a sail sweep back to the left. Just a hint of wood planking, a loose loop of rope and a few quick scribbled flicks of foam underneath, dissolving into white. Keep the figure large, the subject is the navigator. No whole ship, no extra figures.

### Connect · [Athena](../../public/sketches/ink/athena.webp)

Athena communing with her little owl. A serene adult Greek woman in graceful contrapposto, her weight on one leg, a sandalled foot just visible beneath the long delicate vertical folds of her belted peplos. Three-quarter view turning to the right. She wears a beautiful classical Greek helmet tipped high back from her brow, with a tall sweeping horsehair crest, her dark curls braided loosely down her back. A tiny alert owl with intricately etched feathers sits on her raised forearm, looking back into her eyes. Her other hand gathers her flowing mantle. The gesture between the two is intimate, wise and inquisitive. A few light strokes suggesting an olive sprig near her feet. No weapons, no shield.

### Closing

A virtuoso hand drawing in black iron gall pen over faint graphite construction lines. Classical yet very alive, full of human quirks, unfinished searching contours, economical flicks, dry skips of ink and exquisite intricate tapered cross-hatching that wraps the forms. Strong contrasts at the focal point fading to swift airy suggestions at the extremities. Elegant natural anatomy. Lots of untouched white within the drawing. No grey wash, digital gradients, vector outlines, solid fills, poster graphics or photorealism. Neutral monochrome linework directly on spotless pure #ffffff white, no texture or paper colour. A complete, legible silhouette, centred, with generous breathing room of blank white on all four sides. No cropping, no landscape, no border, no text, no signature, no letters or numbers.

## Export check

The four main plates in `public/sketches/ink/` are 1024 × 1536 WebPs. The export used greyscale, a white point of 97% and WebP quality 87. Check all four edges of the decoded image for pure white. Look at a 320-pixel-wide preview to make sure the face and gesture still read. Check the inverted drawing on dark paper for a visible rectangle.

## Extending the nine designs

For the first seven designs the site reflects the source drawing horizontally in the right margin. Draw the figure reaching or looking to the right in the source image. Avoid writing directly on the plate. The hand at the top right of Icarus reaches towards a separate solar drawing supplied by the layout.

Keep the gesture recognisable between editions. Maintain each medium’s own line weight. Use the existing plate in the matching directory as a reference.

The site uses `ink`, `fineliner`, `atlas` and `stipple`. The other directories belong to earlier or retired designs.

| Directory | Treatment |
| --- | --- |
| ink | Graphite construction lines and fine iron gall pen |
| chalk | Red chalk with loose anatomical studies in terracotta |
| atlas | Blue technical pen with fine astronomical construction lines |
| wash | Ink washes and sweeping dry brushstrokes |
| woodcut | Closely spaced engraved marks with sharply tapered ends |
| contour | A few continuous, expressive strokes and open areas |
| charcoal | Broad shadows, soft edges and traces of the first gesture |
| fineliner | Airy curls, loose overlapping feather contours, asterisks and breeze loops |
| stipple | Technical pen dots only. Tone comes from dot spacing, with no outlines or washes |
| marker | Heavy rounded strokes, open scalloped wings and a simple silhouette |

For [Fineliner](../../public/sketches/fineliner/icarus.webp) and [Marker](../../public/sketches/marker/icarus.webp), use the linked drawing as the style reference. Draw unshaded black outlines on white. Keep the interiors blank. Use a square canvas with the gesture facing left. The layout displays these drawings in their original orientation. Draw the sun directly into the Icarus sketch. Use the same pen for the moon and Saturn.

`stipple` has the four main figures, the diagrams (`sphere`, `orbit`, `moon`, `sun`) and `solar`, the small sun beside Icarus. The figures are redraws of the `ink` plates by `fal-ai/nano-banana-pro/edit`, registered to within a pixel or two. The diagrams come from `scripts/stipple-diagrams.py`. When you add a figure, add it to the `drawn` table in `src/data/editions.ts`.

The four primary subjects have a drawing in each of the other directories under `public/sketches/`. New subjects need ink, fineliner and marker drawings. Add them to the figure types in the layouts and to the main page list in `src/components/Margins.astro` once all nine plates exist. The astronomical studies are decorative and do not represent measured orbits.

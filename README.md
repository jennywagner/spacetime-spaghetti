# Spacetime Spaghetti — the code

A small web app (HTML, CSS and JavaScript, no frameworks, nothing to install).
It runs on phones, tablets and laptops.

## Try it on your computer

Double-click `index.html`. It opens in your browser and works without internet.
Nothing is loaded from other servers; the fonts are in the folder `fonts`.

After every change: save the file, then reload the page in the browser.
If something stops working, open the browser's developer console
(Chrome/Edge: F12 → Console; Safari: Develop → Show JavaScript Console):
the red line names the file and line number of the mistake.

## What is in which file

| File | What it does |
| --- | --- |
| `index.html` | The page: the side view, the two squares, the table, the Lens/Source menus, the Games panel, the How panel (all its text), the demo player. |
| `css/style.css` | The look: colours, fonts, sizes, and the phone layouts (sideways and upright). Brand colours are at the top (`:root`). |
| `js/physics.js` | The physics: cosmology, distances, the lens models, image finding, critical curves and caustics, the galaxy (source) models. No drawing. |
| `js/app.js` | The app: reads the controls, draws the side view and the two squares, fills the table, runs the four games. Uses `PHYS` from `physics.js`. |
| `fonts/` | The fonts Bangers and Comic Neue (SIL Open Font License, licence texts included). Keep this folder with the app. |
| `js/demo.js` | The 52-second demo that the "Demo" button in the How panel plays. Drawn live on a canvas, no video file; its music is in `audio/`. |
| `audio/`, `music/` | The demo's music and how it was made (`score.py`, `synth.c`); sources and rights in `music/SOURCES.md`. |
| `LICENSE.txt` | The licence, with a short summary and the exceptions. Always pass it on with the app. |
| `manifest.webmanifest`, `icon-*.png` | Name and icon when the app is added to a phone's home screen. |

## Licence

© 2026 Jenny Wagner, CC BY-ND 4.0: pass it on complete and unchanged, name the author, keep the credits. Changed or translated versions may not be
passed on without the author's permission. Full text and exceptions (fonts, melody): `LICENSE.txt`.

## Things you may want to change

(For the author, or for your own private copy.)

| You want to change … | Look in … | Search for |
| --- | --- | --- |
| Brand colours | `css/style.css` | `:root{` (top of the file) |
| Text of the How panel (incl. Credits) | `index.html` | `id="help"` |
| Start values (redshifts, lens, source, mass, squash) | `js/app.js` | `const st = {` |
| Slider ranges and labels | `js/app.js` | `const PARS`, `const SPARS` |
| Cosmology (H₀, Ωm) | `js/physics.js` | `const H0 = 67.4` |
| Elliptical galaxy (Sérsic n, half-light radius, axis ratio) | `js/physics.js` | `const SER =` |
| Milky-Way-like spiral (disc, bar, arms) | `js/physics.js` | `const MW =` |
| Highest redshift on the ruler | `js/app.js` | `const ZMAX = 10` |
| Games: texts and level buttons | `index.html` | `id="games"` |
| Games: rules, levels, scoring | `js/app.js` | `function startGame` |
| Start size of the elliptical galaxy | `js/app.js` | `reEll: 4` |
| Flash: length of the animation, glow | `js/app.js` | `FLASH_LEAD`, `FL.dur` |
| Time delays (physics) | `js/physics.js` | `L.fermat`, `daysPerAs2` |
| Demo: timing of the scenes | `js/demo.js` | `const T = {` (times in seconds) |
| Demo: the few words shown | `js/demo.js` | `const WORDS = {` |
| Demo: the real lens Q0957+561 (positions, 417-day delay) | `js/demo.js` | `const IMG =` and `417` |

Tip: change one thing at a time and reload. Keep a copy of the folder before big changes.

## Physics in brief (formulas in How → How lensing works → Hard; references in How → Credits)

- Flat ΛCDM, Planck 2018 (H₀ = 67.4 km/s/Mpc, Ωm = 0.315). A distance typed in Mpc is the comoving distance (distance today).
- Lenses: point mass, singular isothermal sphere/ellipsoid (Kormann, Schneider & Bartelmann 1994; Keeton 2001),
  NFW and pseudo-elliptical NFW (Bartelmann 1996; Wright & Brainerd 2000; Golse & Kneib 2002).
- Images of a point source: analytic solutions for the point mass and SIS, bracketed roots for round NFW lenses; grid + Newton steps for squashed lenses.
- Sources: Sérsic n = 4 elliptical (Ciotti & Bertin 1999 for bₙ); Milky-Way-like spiral (Bland-Hawthorn & Gerhard 2016; Vallée 2015, 2017).
- The demo uses Q0957+561: positions from the CASTLES survey (Hubble), time delay 417 ± 3 days (Kundić et al. 1997).
- Demo music: `audio/tarantella.mp3` (52 s, 96 kbit/s). Tarantella Napoletana by Luigi Ricci (1852, public domain), notes from "The Tarantella" in John Chambers' ABC Music Collection (details in `music/SOURCES.md`), our own arrangement: form intro + A A B C C + final chord at 100 dotted quarters per minute, so section B starts at 20.4 s when the demo glides into the app. Made with `music/score.py` (notes and chords) and `music/synth.c` (Karplus–Strong plucked strings and a tambourine); see the commands at the top of `music/score.py`. The music is decoded once with Web Audio and played from memory; while it plays, the demo's clock is the music's clock, so the music is never moved during playback (only when you jump or scrub). For local files or without Web Audio the `<audio>` element is used and re-synced if it drifts by more than 0.5 s. Mute/unmute: 🔊 button, remembered in the browser. Progress bar: tap to jump, drag to scrub (the demo pauses while you drag).
- Demo part 1, the curved grid: the grid is made of light. Lines from right to left are light rays from the far-away quasar; lines from top to bottom are light fronts (where one flash is at the same moment). In empty space it is a square grid. With the galaxy, each ray is traced step by step through its gravity, using the refractive index n = 1 + 2GM/(c²√(r² + a²)) (a Plummer sphere): rays bend by k·b/(b² + a²) with k = 4GM/c², and travel time ∫ n ds gives the Shapiro delay, so fronts fall behind near the mass and fold. The mass is chosen so that two grid lines, A and B, meet exactly at you; B passes closer and arrives about one grid step later (thin-lens Fermat estimate agrees within about 5 %). Bending and delay are exaggerated; the time between A and B is shown in slow motion as 417 days. Change it in `const GR =` (galaxy position, core size `a`, which grid lines are A and B).

## Put it online

This folder is the complete public version, with music. There is only this one edition.

See CHANGES.md for the changes to the teaching text and controls.

Upload the whole folder (you can leave out `tests` and `music`, but keep `LICENSE.txt`, `fonts` and `audio`) to any web space that shows normal web pages, for example:

- your university's personal web pages, or
- GitHub Pages (free): make a public repository, keep the original directory layout,
  then Settings → Pages → Deploy from branch `main`.

On a phone: open the address, then Share → "Add to Home Screen" (iPhone) or menu → "Add to Home screen" (Android).
The app then opens full screen from its own icon.

## How panel
`index.html`, `<div class="ov" id="help">`: a list (▶ Demo, Use the app, How lensing works, For teachers, Credits) and one page each, like the Games menu.
"How lensing works" has three levels in `<div class="lvtext" data-lv="easy|medium|hard">` (switch: `.hlv`, remembered in the browser).
Edit the text there directly. The pictures are inline SVG; the caustic picture uses the app's own physics
(squashed isothermal lens, σ = 250 km/s, q = 0.6, z 0.5 / 2). Code: `helpShow`, `helpLevel` in `js/app.js`; styles at the end of `css/style.css`.

## Tests
`cd tests && ./run_all.sh ..` (runtime varies by machine) runs 218 checks: physics against exact formulas, astropy, lenstronomy and
50-digit arithmetic, and the app in a browser (what it displays, texts, games, screen sizes, network, memory, speed).
It writes `tests/out/report.html` and runs the supplementary keyboard, zoom, caustic and audio checks in `revision_tests.py` separately. Needs Node.js and Python with
`pip install lenstronomy astropy mpmath scipy playwright && playwright install chromium`.

## How the app stays fast (for changes in `js/app.js`)
- `lensMap` keeps the deflection of a quarter of the square while the lens and the window stay the same; the rest follows by mirror symmetry.
  A new lens model must be symmetric in x and y, or this has to change (and `curves` in `physics.js`, too).
- `analyzeExtended` finds the images of galaxies in a square given by `PHYS.reach`, not in the visible window. `shownImgs()` is what the pupil
  sees: a closed ring counts as one entry.
- `gIndex` gives the colour of the elliptical galaxy from a table; it must stay equal to `lIndex` of the brightness (tested in group Q).

## Revision checks

See BENCHMARKS.md for paired timings. The main HTML report is generated from the six result groups. The separate regression script checks source-plane zoom, a radial fold, keyboard operation, menu focus, and the local sound control. It uses a temporary copy and prints its results to the terminal. The test scripts require a working Playwright Chromium installation.

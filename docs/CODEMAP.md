# Code map

Describes `fork/river-life-story-chapters` at `6a1b86e` (4 Dec 2026, open pull request 2). Update it when files are added, removed or
change job.

## How a frame is drawn

`main.js` reads river progress (0..1) from `riverScroll` → `hub.update` moves the camera and mood →
`hub.render` runs scene → AO → clouds + sky → bloom in HDR → `compositor` tone maps and grades.
Enter World renders the study through its own pipe and the compositor opens a portal between the two.

## Page and entry

| File | Job |
| --- | --- |
| `index.html` | All UI markup: header, titles, chapter nav, Brief panel, loader |
| `src/style.css` | UI, labels, panels, loader (some `.memory` / `.label-ice` / `.label-card` styles are from old worlds) |
| `src/main.js` | Renderer, study, enter/leave, chrome, adaptive resolution, boot sequence |

## River (`src/river/`)

| File | Job |
| --- | --- |
| `story.js` | The five chapters (position, copy, docks) and per-chapter moods |
| `profile.js` | Verified biography, the source of truth |
| `land.js` | River path and width, height field, terrain meshes, mood and palette textures |
| `terrain.js` | Ground material: grass, sand, rock, wet edge, footpath |
| `water.js` | River surface shader |
| `ocean.js` | Sea plane, sea stacks, lighthouse, Cutty Sark |
| `grass.js` | Instanced blades that follow the camera |
| `flora.js` | Places trees and rocks, wind and leaf lighting, shadow proxies |
| `trees.js` | Procedural tree species and painted leaf cards |
| `rocks.js` | Boulder geometry and material |
| `sky.js` | Motes and birds (`createSky` is no longer used) |
| `landmarks.js` | Places each chapter's landmark on the bank, sinks it onto the slope |
| `cities.js` | Landmark set per chapter (Gateway promenade, Wada, Charminar plaza, house) |
| `shaniwar.js`, `charminar.js`, `house.js` | Hand-built landmark models |
| `masonry.js` | Weathered stone material |
| `smooth.js` | Rounded geometry helpers |
| `stoneTex.js` | Unused |

## Worlds (`src/worlds/`)

| File | Job |
| --- | --- |
| `hub.js` | River scene, lights and shadows, camera path |
| `study.js` | The shared study: desk objects with hover tags and camera focus; the corkboard marks the chapter you came from. Object content is not written yet |
| `inktown.js`, `chamber.js`, `frozen.js` | Unused old worlds |

## Core and libs

| File | Job |
| --- | --- |
| `core/atmosphere.js` | Hub render chain; saved sky (`public/sky/`, `core/skyBaked.js`) and its light |
| `core/compositor.js` | Final tone map, grade, world transition |
| `core/bloomPipe.js` | Bloom chain for the study |
| `core/riverScroll.js` | Wheel, touch and key input to damped progress |
| `core/hdri.js` | Unused (old Polyhaven HDRI loader) |
| `core/labels.js` | HTML labels pinned to 3D points |
| `core/audio.js` | Generated ambience and birdsong |
| `core/palette.js` | UI and 3D colour roles (imported by `story.js`) |
| `core/bake.js` | Merges static meshes by material |
| `core/props.js`, `core/textures.js` | Unused by the live site (old boat and keepsake props) |
| `core/scroll.js`, `core/env.js`, `core/crystals.js` | Unused, or used only by `frozen.js` |
| `lib/noise.js`, `lib/jsnoise.js` | GLSL noise; JS noise and seeded `rng` |
| `vendor/railisland-*.js` | Generated CC0 models: Gateway of India, Cutty Sark |

## Other

| Path | Job |
| --- | --- |
| `scripts/shot.mjs` | Screenshot a scroll position or world (needs the dev server on port 5179) |
| `scripts/fetch-gateway.mjs` | One-off helper used while sourcing the vendored model |
| `.cursor/briefs/` | Past task briefs: history and intent, partly superseded by the code |
| `netlify.toml` | Build and publish settings |

## Known loose ends

- `lenis`, `three-bvh-csg` and `three-mesh-bvh` are in `package.json` but nothing in `src/` imports them.
- `@takram/three-geospatial` is imported but only installed as another package's dependency.
- The production JS is one chunk of about 1.6 MB (498 kB gzipped).

## Loading order (branch perf/load-time)

- `main.js`: sky lighting first, then terrain, water and landmarks are compiled and shown. Grass, trees,
  sea, motes and birds follow one at a time (`hub.addDetails`); `body[data-complete]` marks the end.
- The study is built the first time ENTER WORLD is clicked.
- `core/flags.js`: shadows are off; `?shadows=1` turns them back on to compare.
- The sky is a saved image; `public/atmos/` and the `@takram` packages are no longer loaded.

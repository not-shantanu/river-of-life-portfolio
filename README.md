# River of Life

Shantanu Khoraskar's portfolio: one sunny day on a river, from Nanded to the open sea.

    npm install
    npm run dev        # http://localhost:5173
    npm run build      # static site in dist/, runs from any host or sub-folder

Add `?q=low`, `?q=mid` or `?q=high` to force a quality tier. Otherwise the site picks one from the GPU (`src/core/quality.js`) and then lowers or raises resolution to hold the frame rate.

## Checking a change

    npm test           # tests the travel controls and the sound switch, builds, then makes one short visit in Chrome

`node --test scripts/*.test.mjs` runs only the first part: which keys move the boat, which way, and when it stops; and that the sound switch copes with a browser that has no sound, and rests when it is off. It needs no browser and takes under a second.

The visit loads the river, begins, travels to a chapter, opens and closes About, steps inside and comes back. It stops at the first script error, missing file or step that does not happen. Set `CHROME=/path/to/chrome` if Chrome is not in its usual place. Without a graphics card it takes a few minutes.

## Where things live

| To change | Edit |
| --- | --- |
| Chapter text, dates, colours, water, exposure | `src/river/story.js` |
| Roles, education, projects | `src/river/profile.js` |
| Interface | `index.html`, `src/ui.js`, `src/style.css` |
| Shape of the river and hills | `src/river/land.js` |
| What grows where | `src/river/forest.js` |
| Water | `src/river/water.js` |
| Render chain (occlusion, water, bloom, light shafts) | `src/core/pipeline.js` |

## Baked assets

The skies are rendered offline, so visitors get volumetric clouds for the price of an image:

    cd tools/sky
    gcc -O3 -march=native -ffast-math -fopenmp sky.c -o sky -lm
    python3 bake.py              # about 25 minutes on two cores; add "1024 256" for a quick look

`tools/textures.py` rebuilds the ground, rock, water and noise tiles. `tools/font.sh` rebuilds the subset font for the place names in Devanagari.

## Credits

Ground037 and Rock023 scans by ambientCG (CC0). Gateway of India and Cutty Sark models in `src/vendor`. Type: Tiro Devanagari Marathi and Hind (OFL).

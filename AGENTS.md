# Rulebook: River of Life

The one source of rules for every coding agent (Claude Code, Cursor and others). `CLAUDE.md` and
`.cursor/rules/rulebook.mdc` only point here. Change rules here, nowhere else.

File-by-file map: [docs/CODEMAP.md](docs/CODEMAP.md).

## What this is

Shantanu Khoraskar's personal portfolio: one continuous land with a river through it, each stretch
a chapter of their life (Nanded → Pune → Mumbai → Hyderabad → open sea), with Enter World leading
through a portal into one shared study room.

The goal, from the owner (`.cursor/briefs/taste-board-v2.md`): communicate who they are, how they grew
up and how they got into design. It is not a work dump. It should be good enough to submit to Awwwards
and GSAP showcases: modern, personal, intentional 3D, with a natural feel. Their references are
Messenger (abeto.co) and Igloo Inc. Anything that looks generic, including type, fails the bar.

## Before starting work

1. `git fetch --all` and `git status -sb`. Then check open pull requests (`gh pr list`): the newest work
   can sit on the `fork` remote (`shantanukhoraskar`) in an unmerged PR while `origin/master` is behind.
2. If behind with uncommitted changes, stop and ask. Never discard, reset or overwrite local work.

## Facts and copy

- `src/river/profile.js` is the only source of biographical facts. Never invent memories, dates,
  numbers, employers or feelings. If something is missing, ask.
- Copy is duplicated in `index.html` (brief panel and header), `src/river/story.js`
  and `src/worlds/study.js`. Change a fact in all of them.
- The repo is public. Do not add private details (addresses, phone numbers, family names).

## Stack

- Vite, Three.js r187 (plain JavaScript, no framework), GSAP.
- River hub post chain: `postprocessing` + `n8ao` over a saved sky image (`src/core/atmosphere.js`,
  `public/sky/`, `src/core/skyBaked.js`). No runtime atmosphere or clouds: they dominated load time. The study uses three's `EffectComposer` (`src/core/bloomPipe.js`).
  Keep the two chains separate.
- `.cursor/skills/awwwards-3d/SKILL.md` is general taste guidance. Its locked versions, single-file
  HTML default and "built-in composer only" rule do **not** apply here.
- Ask before adding a dependency or a remote asset.

## Visual rules

- Real places must be recognisable: Gateway of India, Charminar, Shaniwar Wada, the Nanded house.
  Work from reference proportions, not decorated boxes.
- Indian landscape: neem/mango, banyan, ashoka, gulmohar, coconut palm.
- The river camera looks straight down the river and never yaws toward landmarks.
- Scroll is continuous and damped, with no chapter snapping (this overrides older briefs).
- One saved sky and one sun for the whole river; its light constants are in `skyBaked.js`.
- Nothing changes instantly. Ease it, and make motion depend on `dt`, not frame count.
- No fake effects that read as props (the source waterfall, pier palms and city blocks were removed
  on purpose; do not bring them back).

## Code rules

- Match the surrounding style: ES modules, 2-space indent, single quotes, semicolons, long lines
  allowed, comments only for the non-obvious why.
- World units: the river runs toward -Z, `LEN = 1000`; chapter position is `t * LEN`.
- Terrain shape lives in `rawHeight` / `halfWidth` (`land.js`). Everything else samples `heightAt`.
- Seeded randomness (`rng`) for anything placed in the world.
- Performance: instance or `bakeStatic` repeated meshes, give shadow casters cheap proxies, keep the
  adaptive pixel ratio in `main.js`.
- Vendored models in `src/vendor/` are generated and CC0. Do not edit them; keep the credit header.

## Verifying

- `npm run build` must pass.
- For anything visual, look at it: `npm run dev -- --port 5179`, then
  `node scripts/shot.mjs <name> <scroll 0..1> [waitMs] [childhood|pune|mumbai|hyderabad]`
  (a chapter id enters the study from that chapter)
  (uses Edge on Windows, writes to `screenshots/`). A build passing is not proof it looks right.
- Judge screenshots honestly: faceted or lollipop trees, flat ground, boxy buildings, black metals,
  muddy fog, washed-out frames.
- Check the console for shader errors; they do not fail the build.

## Git and deploy

- Commit or push only when asked. Branch first; `master` is the main branch.
- Netlify builds with `npm run build` and publishes `dist/` (`netlify.toml`). Deploy only when asked.

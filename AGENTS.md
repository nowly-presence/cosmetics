# Nowly cosmetics kit

Tools and rules to create and publish Nowly cosmetics (themes, companions, ambiences, effects, seasonal decors). The cosmetics themselves live in `src/`, their Blockbench sources in `models/` and the shared drawing library in `lib/`: they are never committed. `.gitignore` also keeps out `dist/`, `retired/`, `node_modules/`, `.env` and the dev keys, so nothing is revealed before its release and no secret is committed.

To create a cosmetic, follow the skill `.claude/skills/create-cosmetic/SKILL.md`.

## Commands

Run from this folder, inside a clone of the Nowly monorepo (`packages/cosmetics`).

| Command | Effect |
|---|---|
| `pnpm cosmetic new <type> <id>` | creates `src/<category>/<YYYY_MM_DD>_<id>/` from `templates/zone-demo` |
| `pnpm cosmetic build` | builds every cosmetic into `dist/<id>.json` |
| `pnpm cosmetic preview [id ...]` | opens the real extension with the cosmetic equipped in headless Chrome and saves `preview.png` (set `CHROME_PATH` if Chrome is elsewhere) |
| `pnpm cosmetic publish <id ...\|all>` | uploads the package to the API and creates the offers of `manifest.json` |
| `pnpm cosmetic code <id ...> [--label --code --uses --from --until]` | creates a redeem code for published cosmetics (several ids make a pack) through `/admin/redeem-codes`; the code is printed once |

Publishing and codes need `NOWLY_API` (for example `https://api.nowly.me`) and `NOWLY_API_SECRET` (the `API_SECRET_KEY` of that API), read from the environment or from a git-ignored `.env` in this folder. Each upload of an id is a new version at a new unguessable address; owners receive it on their next opening. Run `preview`, then `build`, then `publish`.

## Folder

`src/<category>/<YYYY_MM_DD>_<name>/`, categories `themes`, `companions`, `ambiences`, `effects`, `decors`.

| File | Required | Content |
|---|---|---|
| `manifest.json` | yes | everything about the cosmetic, see below |
| `style.css` | no | restyles the real interface |
| `script.ts` | no | draws and reacts, runs in an isolated page |
| `preview.json` | no | how `pnpm cosmetic preview` stages this cosmetic: `with` (ids equipped alongside), `settle` (ms), `focus` (hook shown alone), `within` (ancestor of that hook, default `main`), `hide`. Never shipped or published |
| `preview.png` | yes before publishing | showcase made by `pnpm cosmetic preview`: the cosmetic as an object on a stage, never the interface, checked by eye before publishing (see the skill, step 4) |
| `models/*.bbmodel` | no | Blockbench free format, embedded PNG textures, cubes only |
| `assets/*.{png,jpg,webp}` | no | images |

A package is 2 MiB at most.

## manifest.json

```json
{
  "id": "ice-dragon",
  "type": "cosmetic",
  "slot": "companion",
  "library": 1,
  "layer": "front",
  "order": 800,
  "variables": ["--dragon-frost"],
  "name": { "en": "Ice dragon", "fr": "Dragon de glace" },
  "description": { "en": "Flies over the panel, then sleeps on your bar." },
  "legendary": true,
  "offers": [
    { "key": "avent-2026-24", "kind": "button", "opensOn": "2026-12-24", "closesOn": "2026-12-31", "status": "published" }
  ]
}
```

Engine fields (shipped in the package):

- `id`: lowercase letters, digits and dashes, unique. An id ending with `-demo` is never published.
- `type`: `cosmetic` or `decor`. `slot` (`theme`, `companion`, `ambience`, `style`) is required for a cosmetic. Only one theme and one ambience are equipped at a time.
- `library`: library version the script needs, currently `1`.
- `layer`: `front` (default, above the panel) or `back` (behind the content). `order`: 0 to 1000, lower paints first.
- `appearance`: `"dark"` forces the dark theme. `variables`: CSS custom properties the script reads, delivered in `scene.palette`.
- `variants` (optional, 12 at most, shipped in the package): colour options shown as round swatches under the cosmetic, like Discord avatar decorations. Each is `{ "id": "rose", "name": { "en": "Rose", "fr": "Rose" }, "color": "#e0527a", "variables": { "--primary": "#e0527a" } }`: `id` lowercase letters, digits and dashes and unique, `name` per language, `color` the swatch as `#rrggbb`, `variables` CSS custom properties overridden while it is chosen (colour values only: `#hex`, `rgb()`, `hsl()`). Whoever owns the cosmetic owns every variant; the choice is stored on the device. Overrides apply to the stylesheet and, for names also listed in `variables`, to `scene.palette`. No variants means no swatches.

Publishing fields (sent to the API, never shipped):

- `name` and `description`: per language (`en`, `fr`, `es`, `de`, `pt-BR`, `pl`, `ja`, `ko`, `tr`, `ms`, `el`). With English only, the API translates.
- `legendary`: shown as legendary.
- `offers`: how people get it, one entry per key. `kind` is `button` (claimed by a button or a door coded in the extension with this exact key, like the advent doors `avent-2026-01` to `avent-2026-24`), `gift` (offered when Nowly opens, `title` per language) or `decor` (shown to everyone during its dates, for a `decor`). Dates are `YYYY-MM-DD` days. With `timeZone` `local` (default) each person gets it at their own midnight, checked by the server clock with the device UTC offset bounded to UTC−12..UTC+14; an IANA zone (`Europe/Paris`) fixes one midnight for everyone; `closesOn: null` never ends. `conditions`: `{ "type": "signedIn" }`, `{ "type": "claimedPrefix", "prefix": "avent-2026-" }`. `status`: `draft` (default) or `published`.
- A group is several cosmetics with the same dates; a series is several cosmetics whose keys and dates follow each other. Both are just the offers written in each manifest, published together with `pnpm cosmetic publish all`.

## CSS

Anything that must stick to a scrolling element (snow on cards) is CSS on its hook, never canvas: the script trails the scroll by a frame or two. Target only hooks and colour tokens: `[data-cosmetic="header" | "logo" | "dock" | "card" | "artwork" | "switch" | "button" | "stage-back" | "calendar"]` and variables such as `--primary`, `--surface`, `--neutral`, `--on-surface`. Refused: any backslash, `@import`, `@namespace`, `image-set(`, `image(`, `src(`, `element(`, `cross-fade(`, and any `url()` that is not `url("assets/<file>")` or `url("#cos-neon")` (neon glow filter provided by the extension, recoloured with `--neon-wide`, `--neon-near`, `--neon-hot`). Images must be PNG, JPEG or WebP.

## Script

One global, `cosmetic` (types: `@nowly/shared/cosmetic-library`). No network, no storage, no access to the interface.

| Function | Use |
|---|---|
| `cosmetic.frame((ctx, scene) => {})` | draw every frame, in panel pixels |
| `cosmetic.on("activity-start" \| "switch" \| "zone-click", ({ zone, at, scene }) => {})` | react |
| `cosmetic.zone(id, rect, label)` | inside `frame`: clickable area, 160 px a side at most, 8 zones and 51 200 px² in total |
| `cosmetic.model("models/name.bbmodel")` | parse a model of the package |
| `cosmetic.draw(ctx, model, { scale, yaw, pitch, skin, show, pose })` | draw it at the current origin, `false` until textures are ready |
| `cosmetic.shared` | object shared by every equipped cosmetic |

`scene`: `width`, `height`, `time` and `delta` in seconds, `calm` (0 to 1, rises when the mouse rests), `cursor`, `moved`, `taps`, `hooks` (per hook, the list of visible elements with `rect` and `radius`: `scene.hooks.dock?.[0]`), `palette`, `equipped` (ids), `day` (`YYYY-MM-DD`, local), `visits`, `language` (for zone labels).

Conventions between cosmetics: `scene.equipped.includes("hats")` puts hats on companions; ground (the pile at the bottom of the panel) belongs to whichever equipped cosmetic claims it with the highest priority: `createGround({ id, priority, start, max, growth, paint })` from `lib/ground.ts`, then `ground.tick(ctx, scene)` every frame (winter 100, petals 200, aquarium 300 with no `paint` = flat floor); companions read the winner through `pileAt` from `lib/kit.ts`. An ambience calls `markWeather(scene)` every frame to stop the winter snowfall. A new pile needs no extension change; ambiences and weather stop while the `calendar` hook is visible. Everything animated must stay calm and readable: no flashing, nothing that hides text.

Model parts are animated by name through `pose` and hidden through `show`: renaming an element breaks its animation.

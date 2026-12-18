---
name: create-cosmetic
description: Create a Nowly cosmetic (theme, companion, ambience, effect or seasonal decor) from an idea, check it on the real extension and prepare its publication. Use when asked to make, draw, model or publish a Nowly cosmetic.
---

# Create a Nowly cosmetic

Read `AGENTS.md` in this folder first: it is the reference for the manifest, the CSS rules and the script library.

## 1. Pin down the idea

Ask only what changes the result: the type, what it looks like, how it moves or reacts, and how people get it (a button or door key, a gift on opening, or a decor shown to everyone, with its dates). Pick the type:

| Type | Typical content |
|---|---|
| theme | `style.css` with colour tokens under `:root` and `:root.dark`, optional animated background script on `layer: "back"` |
| companion | `script.ts` drawing a Blockbench model, sitting on the `dock` hook or walking along the bottom |
| ambience | `script.ts` with weather that grows with `scene.calm` and stops on the `calendar` hook |
| style (effect) | a small CSS or script detail: mouse trail, glow, spinning artwork |
| decor | `type: "decor"`, shown to everyone during its offer dates |

## 2. Scaffold

`pnpm cosmetic new <type> <id>`, then edit `src/<category>/<date>_<id>/manifest.json`: English `name` and `description` at least, `variables` for every colour the script reads, and the `offers`. If the cosmetic comes in several colours, add `variants` (id, `name` per language, swatch `color`, `variables` overriding the colours; see `AGENTS.md`): the script reads them through `variables`, so list every overridden name the script uses there.

## 3. Make it

- Colours come from CSS variables declared in `style.css` and listed in `variables`, never hard-coded in the script, so light and dark both work.
- Companions and any 3D object: model them with the Blockbench MCP server when it is available (tools prefixed `mcp__blockbench`), otherwise write the `.bbmodel` JSON by hand. Free format, cubes only, element rotation and groups ignored, PNG textures embedded in the file. Name the parts that move (`head`, `wing_left`, `wing_right`, `tail`, `leg_*`, `foot_left`, `foot_right`) and animate them with `pose`; hide variants with `show` (`head_open`, `head_shut` for blinking eyes). Save the file in the cosmetic's `models/` folder.
- Draw in panel pixels from `scene.hooks` (`dock`, `card`, `header`, `logo`), never at fixed coordinates: the panel width changes.
- Keep it calm: nothing flashing, nothing covering text for long, and respect `calm` for anything that fills the screen.
- Clickable parts use `cosmetic.zone` with a label in `scene.language`.

## 4. Check it

1. Type check: from `apps/extension`, `npx tsc -p ../../packages/cosmetics/tsconfig.json`.
2. `pnpm cosmetic preview <id>`, then open `preview.png` and check it yourself. The preview is mandatory and must sell the item at a glance, like a game locker: the cosmetic shown as an object on the showcase stage, never a screenshot of the interface. Companions are the model alone, centred and large; a style that restyles one element (`focus` in `SCENES`) is that element alone; every other ambience, effect or decor needs its own object, `models/previews/<id>.bbmodel` at the root of the kit (Blockbench, same rules as step 3, about 25 units wide or tall, seen from the front and its right side); themes are shown by the paint bucket (`models/paint-pot.bbmodel`), recoloured from their `--primary`, `--secondary`, `--tertiary` and `--tertiary-accent` tokens, so declare all four under `:root.dark`. If the item is small, off-centre, cut, empty, hidden behind something or not recognisable, fix the scene in the cosmetic's own `preview.json` (`with`, `settle`, `focus`, `within`, `hide`) and capture again. Never publish with a preview you have not looked at.
3. `pnpm cosmetic build` must list the id without error. A failure names the refused rule (CSS, image type, size).
4. Optional live check: `?packages=<id>` on the extension preview (`pnpm --filter @nowly/extension preview`).

## 5. Publish

Only when the person asks: `pnpm cosmetic publish <id>` (or `all` for a group or a series). It needs `NOWLY_API` and `NOWLY_API_SECRET`; never ask for or type the secret yourself, let the person set it. Offers with `status: "draft"` stay invisible until they are published from the admin (`account.nowly.me/moderation/cosmetics`).

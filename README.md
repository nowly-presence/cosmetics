# Nowly cosmetics kit

Source of the Nowly cosmetics (themes, companions, ambiences, effects, seasonal decors) and the tools to build, preview and publish them. Rules and the `manifest.json` format are in [AGENTS.md](AGENTS.md).

## Setup

Clone this repository as `packages/cosmetics` inside a clone of the [Nowly monorepo](https://github.com/nowly-presence/nowly): the scripts reuse the extension (`apps/extension`) and `packages/shared`.

```sh
pnpm install
pnpm cosmetic build
pnpm cosmetic preview <id>
```

Publishing and redeem codes need `NOWLY_API` and `NOWLY_API_SECRET` in a git-ignored `.env`; only the maintainers have them.

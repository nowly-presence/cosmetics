import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
if (existsSync(join(HERE, ".env"))) process.loadEnvFile(join(HERE, ".env"));

const CATEGORIES = { theme: "themes", companion: "companions", ambience: "ambiences", style: "effects", decor: "decors" };
const COMMANDS = { build: "build-cosmetics", preview: "capture-previews", publish: "publish-cosmetics" };
const [command, ...rest] = process.argv.slice(2);

const usage = () => {
  console.log(`Usage:
  pnpm cosmetic new <type> <id>      type: ${Object.keys(CATEGORIES).join(", ")}
  pnpm cosmetic build                build every cosmetic into dist/
  pnpm cosmetic preview [id ...]     capture the real extension with the cosmetic, saved as preview.png
  pnpm cosmetic publish <id ...|all> upload to the API and create the offers of manifest.json
  pnpm cosmetic code <id ...>        create a redeem code for published cosmetics (several ids make a pack)
      --label <text> --code <custom code> --uses <max uses> --from <date> --until <date>
Publishing and codes need NOWLY_API and NOWLY_API_SECRET.`);
  process.exit(command ? 1 : 0);
};

if (command === "new") {
  const [type, id] = rest;

  if (!CATEGORIES[type] || !/^[a-z0-9-]{1,64}$/.test(id ?? "")) usage();

  const today = new Date().toISOString().slice(0, 10);
  const target = join(HERE, "src", CATEGORIES[type], `${today.replaceAll("-", "_")}_${id.replaceAll("-", "_")}`);

  if (existsSync(target)) throw new Error(`${target} already exists`);

  cpSync(join(HERE, "templates", "zone-demo"), target, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(target, "manifest.json"), "utf-8"));
  writeFileSync(
    join(target, "manifest.json"),
    `${JSON.stringify({ ...manifest, id, type: type === "decor" ? "decor" : "cosmetic", slot: type === "decor" ? undefined : type, name: { en: id }, description: {}, offers: [] }, null, 2)}\n`
  );
  console.log(`  ✔ ${target}`);
} else if (command === "code") {
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { label: { type: "string" }, code: { type: "string" }, uses: { type: "string" }, from: { type: "string" }, until: { type: "string" } }
  });
  const api = process.env.NOWLY_API?.replace(/\/$/, "");
  const secret = process.env.NOWLY_API_SECRET;

  if (!api || !secret) throw new Error("Set NOWLY_API (for example https://api.nowly.me) and NOWLY_API_SECRET (the API_SECRET_KEY of that API).");
  if (positionals.length === 0) usage();

  const call = async (method, path, body) => {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) throw new Error(`${method} ${path} failed (${response.status}): ${JSON.stringify(data)}`);

    return data;
  };
  const date = (value) => {
    if (!value) return null;

    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid date: ${value}`);

    return parsed.toISOString();
  };
  const { items } = await call("GET", "/admin/cosmetics/items");
  const itemIds = positionals.map((slug) => {
    const item = items.find((one) => one.slug === slug && !one.retiredAt);

    if (!item) throw new Error(`No published cosmetic "${slug}" on ${api}: run pnpm cosmetic publish ${slug} first.`);

    return item.id;
  });
  const { code, entry } = await call("POST", "/admin/redeem-codes", {
    ...(values.code ? { code: values.code } : {}),
    label: values.label ?? positionals.join(" + "),
    maxUses: values.uses ? Number(values.uses) : null,
    startsAt: date(values.from),
    expiresAt: date(values.until),
    itemIds
  });

  console.log(`  ✔ ${code}  (${entry.items.map((item) => item.slug).join(", ")}, ${entry.maxUses ?? "unlimited"} uses)
  Shown once: copy it now.`);
} else if (COMMANDS[command]) {
  const result = spawnSync("pnpm", ["exec", "tsx", `scripts/${COMMANDS[command]}.ts`, ...rest], {
    cwd: HERE,
    stdio: "inherit",
    shell: process.platform === "win32"
  });
  process.exit(result.status ?? 1);
} else {
  usage();
}

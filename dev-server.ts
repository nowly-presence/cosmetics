import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cosmeticSignedPayload } from "../shared/src/cosmetic-offers";
import { canonicalJson } from "../shared/src/json";

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.COSMETICS_DEV_PORT ?? 8787);
const UPSTREAM = (process.env.COSMETICS_DEV_UPSTREAM ?? "https://api.nowly.me").replace(/\/$/, "");
const SELF = `http://127.0.0.1:${PORT}`;
const KEY_FILE = join(HERE, ".dev-key.json");
const STATE_FILE = join(HERE, ".dev-state.json");
const KEY_PREFIX = "local-";
const OVERRIDES = new Set(["theme-aurora"]);
const OVERRIDE_VERSION = 1000;
const IDS = (process.env.COSMETICS_DEV_IDS ?? "encre,mousse,veilleuse,holo,jelly,constellation,pissenlit,brume,pepin,pixel,cameleon,cactus,pigeon,theme-aurora").split(",");

const b64url = (buffer: Buffer) => buffer.toString("base64url");

const loadKeys = () => {
  if (!existsSync(KEY_FILE)) {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    writeFileSync(KEY_FILE, JSON.stringify({ private: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"), public: b64url(publicKey.export({ type: "spki", format: "der" }) as Buffer) }));
  }

  const stored = JSON.parse(readFileSync(KEY_FILE, "utf-8")) as { private: string; public: string };
  return { privateKey: createPrivateKey({ key: Buffer.from(stored.private, "base64"), format: "der", type: "pkcs8" }), publicKey: stored.public, check: createPublicKey({ key: Buffer.from(stored.public, "base64url"), format: "der", type: "spki" }) };
};

const keys = loadKeys();

const sourceManifests = () => {
  const found = new Map<string, { name: Record<string, string>; description: Record<string, string>; legendary: boolean }>();

  for (const category of readdirSync(join(HERE, "src"))) {
    for (const folder of readdirSync(join(HERE, "src", category))) {
      const path = join(HERE, "src", category, folder, "manifest.json");

      if (!existsSync(path)) continue;

      const manifest = JSON.parse(readFileSync(path, "utf-8")) as { id: string; name?: Record<string, string>; description?: Record<string, string>; legendary?: boolean };
      found.set(manifest.id, { name: manifest.name ?? { en: manifest.id }, description: manifest.description ?? {}, legendary: manifest.legendary === true });
    }
  }

  return found;
};

const revisionOf = (id: string, sha256: string): number => {
  const state: Record<string, { sha: string; rev: number }> = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf-8")) : {};
  const known = state[id];

  if (known?.sha === sha256) return known.rev;

  state[id] = { sha: sha256, rev: (known?.rev ?? 0) + 1 };
  writeFileSync(STATE_FILE, JSON.stringify(state));
  return state[id].rev;
};

const items = () => {
  const manifests = sourceManifests();
  return IDS.flatMap((id) => {
    const file = join(HERE, "dist", `${id}.json`);

    if (!existsSync(file)) return [];

    const body = readFileSync(file, "utf-8");
    const pack = JSON.parse(body) as { manifest: { slot?: string; type: string } };
    const sha256 = createHash("sha256").update(body).digest("base64url");
    const info = manifests.get(id) ?? { name: { en: id }, description: {}, legendary: false };
    const signedAt = new Date(Date.now() - 60_000).toISOString().slice(0, 19) + ".000Z";
    const rev = revisionOf(id, sha256);
    const version = rev + (OVERRIDES.has(id) ? OVERRIDE_VERSION : 0);
    const itemId = `${KEY_PREFIX}${id}`;
    const payload = canonicalJson(cosmeticSignedPayload({ id: itemId, slug: id, version: version, sha256, signedAt }));
    const signature = b64url(sign("sha256", Buffer.from(payload), { key: keys.privateKey, dsaEncoding: "ieee-p1363" }));

    return [
      {
        key: rev === 1 ? `${KEY_PREFIX}${id}` : `${KEY_PREFIX}${id}-${rev}`,
        item: {
          id: itemId,
          slug: id,
          slot: pack.manifest.slot ?? null,
          type: pack.manifest.type,
          legendary: info.legendary,
          name: info.name,
          description: info.description,
          version,
          package: { url: `${SELF}/packages/${id}.json`, sha256, size: body.length, signature, signedAt }
        }
      }
    ];
  });
};

const readBody = (request: IncomingMessage) =>
  new Promise<Buffer>((resolve) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks)));
  });

const cors = (response: ServerResponse) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
};

const json = (response: ServerResponse, status: number, value: unknown) => {
  cors(response);
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
};

const upstream = async (request: IncomingMessage, url: URL, body: Buffer): Promise<Response> => {
  const headers = new Headers();

  for (const [name, value] of Object.entries(request.headers)) {
    if (!value || ["host", "connection", "content-length", "accept-encoding"].includes(name)) continue;

    headers.set(name, Array.isArray(value) ? value.join(",") : value);
  }

  return fetch(`${UPSTREAM}${url.pathname}${url.search}`, { method: request.method, headers, body: body.length && request.method !== "GET" && request.method !== "HEAD" ? new Uint8Array(body) : undefined });
};

const pass = async (response: ServerResponse, result: Response) => {
  cors(response);
  const headers: Record<string, string> = {};

  result.headers.forEach((value, name) => {
    if (!["content-encoding", "content-length", "transfer-encoding", "connection", "access-control-allow-origin"].includes(name)) headers[name] = value;
  });
  response.writeHead(result.status, headers);
  response.end(Buffer.from(await result.arrayBuffer()));
};

const fromUpstream = async <T>(request: IncomingMessage, url: URL, fallback: T): Promise<T> => {
  try {
    const result = await upstream(request, url, Buffer.alloc(0));
    return result.ok ? ((await result.json()) as T) : fallback;
  } catch {
    return fallback;
  }
};

createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", SELF);
  const path = url.pathname;

  if (request.method === "OPTIONS") {
    cors(response);
    response.writeHead(204);
    response.end();
    return;
  }

  try {
    if (path === "/security/public-key") return json(response, 200, { publicKey: keys.publicKey });

    const local = items();

    if (path.startsWith("/packages/")) {
      const file = join(HERE, "dist", `${path.slice("/packages/".length).replace(/[^a-z0-9.-]/g, "")}`);

      if (!existsSync(file)) return json(response, 404, { error: "NOT_FOUND" });

      cors(response);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(readFileSync(file));
      return;
    }

    if (path === "/cosmetics/current" && request.method === "GET") {
      const remote = await fromUpstream<{ serverDay: string; gifts: unknown[]; decors: unknown[] }>(request, url, { serverDay: new Date().toISOString().slice(0, 10), gifts: [], decors: [] });
      return json(response, 200, { ...remote, gifts: [...remote.gifts, ...local.map(({ key, item }) => ({ key, title: { en: `${item.name.en ?? item.slug} (local)` }, state: "open" }))] });
    }

    if (path === "/cosmetics/offers" && request.method === "GET") {
      const wanted = (url.searchParams.get("keys") ?? "").split(",").filter(Boolean);
      const others = wanted.filter((key) => !key.startsWith(KEY_PREFIX));
      const remoteUrl = new URL(url);
      remoteUrl.searchParams.set("keys", others.join(","));
      const remote = others.length ? await fromUpstream<{ serverDay: string; offers: unknown[] }>(request, remoteUrl, { serverDay: new Date().toISOString().slice(0, 10), offers: [] }) : { serverDay: new Date().toISOString().slice(0, 10), offers: [] };
      return json(response, 200, { ...remote, offers: [...remote.offers, ...wanted.filter((key) => key.startsWith(KEY_PREFIX)).map((key) => ({ key, state: "open" }))] });
    }

    if (path === "/cosmetics/claims" && request.method === "POST") {
      const body = await readBody(request);
      const key = (() => {
        try {
          return (JSON.parse(body.toString("utf-8")) as { key?: string }).key ?? "";
        } catch {
          return "";
        }
      })();
      const entry = local.find((one) => one.key === key);

      if (entry) return json(response, 200, { key, item: entry.item, alreadyOwned: false, receipt: null });

      return pass(response, await upstream(request, url, body));
    }

    return pass(response, await upstream(request, url, await readBody(request)));
  } catch (error) {
    return json(response, 502, { error: "UPSTREAM", message: error instanceof Error ? error.message : String(error) });
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Nowly cosmetics dev API on ${SELF} (proxy to ${UPSTREAM}), ${items().length} local cosmetics: ${items().map(({ item }) => item.slug).join(", ")}`);
});

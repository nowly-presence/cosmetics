import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

export const COSMETICS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
export const EXTENSION = process.env.NOWLY_EXTENSION_DIR ?? join(COSMETICS_DIR, "..", "..", "apps", "extension");

process.env.NOWLY_COSMETICS_DIR = COSMETICS_DIR;

export const alias = {
  "@": resolve(EXTENSION, "src"),
  "@messages": resolve(EXTENSION, "messages")
};

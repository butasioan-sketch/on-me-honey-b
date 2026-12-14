// Lädt TypeScript-Module des Repos in node:test (ohne Build): jiti übersetzt TS on the fly
// und löst den Alias "@/" wie tsconfig.json auf. Zusätzliche Aliase ersetzen Module durch Fakes.
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

export function lader(extraAlias = {}) {
  const jiti = createJiti(import.meta.url, {
    alias: { "@": ROOT, ...extraAlias },
    moduleCache: false,
    fsCache: false,
  });
  return (rel) => jiti.import(path.join(ROOT, rel));
}

import { describe, expect, test } from "bun:test";

import { mobileCatalogEn, mobileCatalogPtBr } from "./mobile-catalog";

function collectKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

describe("mobile i18n catalog", () => {
  test("pt-BR and en catalogs have identical key sets", () => {
    expect(collectKeys(mobileCatalogPtBr)).toEqual(collectKeys(mobileCatalogEn));
  });
});

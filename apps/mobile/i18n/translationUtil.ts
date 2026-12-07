import enTranslations from "./locales/en.json";

export function translateKey(reference: unknown, keyPath?: string): string {
  if (keyPath) {
    return isTranslationKeyValid(keyPath) ? keyPath : "";
  }

  if (typeof reference === "string") {
    if (isTranslationKeyValid(reference)) return reference;

    let match: string | undefined;
    const visit = (node: unknown, path: string[]) => {
      if (match || typeof node !== "object" || node === null) return;
      for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
        const nextPath = [...path, key];
        if (typeof child === "string" && child === reference) {
          match = nextPath.join(".");
          return;
        }
        visit(child, nextPath);
      }
    };

    visit(enTranslations, []);
    return match ?? reference;
  }

  return "";
}

export function resolveTranslationKey(value: unknown): string {
  return typeof value === "string" ? translateKey(value) : String(value ?? "");
}

export function isTranslationKeyValid(key: unknown) {
  if (typeof key !== "string") return false;

  return (
    key.split(".").reduce<unknown>((value, segment) => {
      if (typeof value !== "object" || value === null) return undefined;
      return (value as Record<string, unknown>)[segment];
    }, enTranslations) !== undefined
  );
}

import enTranslations from "./locales/en.json";

export function isTranslationKeyValid(key: unknown) {
  if (typeof key !== "string") return false;

  return (
    key.split(".").reduce<unknown>((value, segment) => {
      if (typeof value !== "object" || value === null) return undefined;
      return (value as Record<string, unknown>)[segment];
    }, enTranslations) !== undefined
  );
}

export function resolveTranslationKey(value: unknown): string {
  if (typeof value !== "string") return String(value ?? "");
  if (isTranslationKeyValid(value)) return value;

  let match: string | undefined;
  const visit = (node: unknown, path: string[]) => {
    if (match || typeof node !== "object" || node === null) return;
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = [...path, key];
      if (typeof child === "string" && child === value) {
        match = nextPath.join(".");
        return;
      }
      visit(child, nextPath);
    }
  };
  visit(enTranslations, []);
  return match ?? value;
}

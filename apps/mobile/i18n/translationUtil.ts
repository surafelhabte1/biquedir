import enTranslations from "./locales/en.json";

type TranslationTree = Record<string, unknown>;

const translationKeyByValue = new Map<string, string>();

function indexTranslations(tree: TranslationTree, prefix: string[] = []) {
  for (const [key, value] of Object.entries(tree)) {
    const path = [...prefix, key];
    if (typeof value === "string" && !translationKeyByValue.has(value)) {
      translationKeyByValue.set(value, path.join("."));
    } else if (typeof value === "object" && value !== null) {
      indexTranslations(value as TranslationTree, path);
    }
  }
}

function getTranslation(path: string): unknown {
  return path.split(".").reduce<unknown>((value, segment) => {
    if (typeof value !== "object" || value === null) return undefined;
    return (value as Record<string, unknown>)[segment];
  }, enTranslations);
}

indexTranslations(enTranslations);

export function translateKey(reference: unknown, keyPath?: string): string {
  if (keyPath) {
    return getTranslation(keyPath) === reference ? keyPath : "";
  }

  if (typeof reference !== "string") return "";
  if (isTranslationKeyValid(reference)) return reference;
  return translationKeyByValue.get(reference) ?? reference;
}

export function resolveTranslationKey(value: unknown): string {
  return typeof value === "string"
    ? translateKey(value)
    : String(value ?? "");
}

export function isTranslationKeyValid(key: unknown): boolean {
  return typeof key === "string" && typeof getTranslation(key) === "string";
}

export function translateText(
  value: unknown,
  translate: (key: string) => unknown,
): string {
  if (typeof value !== "string") return String(value ?? "");

  const key = resolveTranslationKey(value);
  return isTranslationKeyValid(key)
    ? String(translate(key) ?? value)
    : value;
}

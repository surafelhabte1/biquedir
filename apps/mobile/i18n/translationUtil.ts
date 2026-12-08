import enTranslations from "./locales/en.json";
import type { TFunction } from "i18next";

type TranslationTree = Record<string, unknown>;

const translationKeyByValue = new Map<string, string>();
const interpolatedTranslations: Array<{
  key: string;
  pattern: RegExp;
  parameters: string[];
  specificity: number;
}> = [];

function indexTranslations(tree: TranslationTree, prefix: string[] = []) {
  for (const [key, value] of Object.entries(tree)) {
    const path = [...prefix, key];
    if (typeof value === "string") {
      const keyPath = path.join(".");
      if (!translationKeyByValue.has(value)) {
        translationKeyByValue.set(value, keyPath);
      }

      const parameters = [...value.matchAll(/\{\{([\w.-]+)\}\}/g)].map(
        (match) => match[1],
      );
      if (parameters.length) {
        const parts = value.split(/\{\{[\w.-]+\}\}/g);
        const pattern = new RegExp(
          `^${parts.map(escapeRegExp).join("([\\s\\S]*?)")}$`,
        );
        interpolatedTranslations.push({
          key: keyPath,
          pattern,
          parameters,
          specificity: parts.reduce((total, part) => total + part.length, 0),
        });
      }
    } else if (typeof value === "object" && value !== null) {
      indexTranslations(value as TranslationTree, path);
    }
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getTranslation(path: string): unknown {
  return path.split(".").reduce<unknown>((value, segment) => {
    if (typeof value !== "object" || value === null) return undefined;
    return (value as Record<string, unknown>)[segment];
  }, enTranslations);
}

indexTranslations(enTranslations);
interpolatedTranslations.sort(
  (left, right) => right.specificity - left.specificity,
);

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
  translate: TFunction,
): string {
  if (typeof value !== "string") return String(value ?? "");

  const key = resolveTranslationKey(value);
  if (isTranslationKeyValid(key)) {
    return String(translate(key) ?? value);
  }

  for (const entry of interpolatedTranslations) {
    const match = value.match(entry.pattern);
    if (!match) continue;

    const options = Object.fromEntries(
      entry.parameters.map((parameter, index) => [parameter, match[index + 1]]),
    );
    return String(translate(entry.key, options) ?? value);
  }

  return value;
}

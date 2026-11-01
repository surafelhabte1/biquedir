import enTranslations from "./locales/en.json";
export function isTranslationKeyValid(key: any) {
  return Object.prototype.hasOwnProperty.call(enTranslations, key);
}

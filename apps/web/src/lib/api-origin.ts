export function getApiOrigin(): string {
  const value = process.env.API_ORIGIN;
  if (!value) throw new Error("API_ORIGIN must be configured.");

  const origin = new URL(value);
  if (!["http:", "https:"].includes(origin.protocol) || origin.origin !== value || origin.username || origin.password) {
    throw new Error("API_ORIGIN must be an HTTP(S) origin without credentials or a path.");
  }
  return origin.origin;
}

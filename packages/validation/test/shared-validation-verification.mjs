import { z } from "zod";

const UuidSchema = z.uuid();

const accepted = [
  "79000000-0000-4000-8000-000000000010",
  "550e8400-e29b-41d4-a716-446655440000",
];

const rejected = [
  "",
  "not-a-uuid",
  "79000000",
  "79000000-0000-4000-8000",
];

for (const value of accepted) {
  if (!UuidSchema.safeParse(value).success) {
    throw new Error(`Expected UUID to be accepted: ${value}`);
  }
}

for (const value of rejected) {
  if (UuidSchema.safeParse(value).success) {
    throw new Error(`Expected UUID to be rejected: ${value}`);
  }
}

console.log(
  "[PASS] Shared UUID validation accepts valid and rejects malformed identifiers.",
);

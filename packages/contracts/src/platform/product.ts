export const PRODUCT_CODES = [
  "EDIR",
  "EQUB",
] as const;

export type ProductCode = (typeof PRODUCT_CODES)[number];

export interface ProductAccessReference {
  product: ProductCode;
  enabled: boolean;
}
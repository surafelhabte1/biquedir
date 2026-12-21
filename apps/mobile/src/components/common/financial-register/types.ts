export type FinancialDirection = "INCOME" | "EXPENSE";

export type FinancialRegisterEntry = {
  id: string;
  title: string;
  category: string;
  amount: string;
  currency: string;
  date: string;
  source?: "MANUAL" | "MEMBER_PAYMENT" | "BENEFIT_SUPPORT";
  paymentMethod?: string | null;
  reference?: string | null;
  evidenceFileId?: string | null;
  evidenceFilename?: string | null;
  evidenceMediaType?: string | null;
  status?: string;
  searchText?: string;
};

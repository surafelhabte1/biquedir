export type FinancialDirection = "INCOME" | "EXPENSE";

export type FinancialRegisterEntry = {
  id: string;
  title: string;
  category: string;
  amount: string;
  currency: string;
  date: string;
  details: string;
  status?: string;
  searchText?: string;
};

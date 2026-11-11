export interface CreatePersonInput {
  givenName: string;
  fatherName?: string;
  grandfatherName?: string;
  phone?: string;
  email?: string;
  identityType?: string;
  identityValue?: string;
}

export interface PersonIdentity extends CreatePersonInput {
  userId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonLookupInput {
  name?: string;
  phone?: string;
  email?: string;
  identityType?: string;
  identityValue?: string;
  limit?: number;
}

export interface PersonCandidate {
  userId: string;
  givenName: string;
  fatherName?: string;
  grandfatherName?: string;
}

export interface PersonLookupResult {
  candidates: PersonCandidate[];
  hasMore: boolean;
}

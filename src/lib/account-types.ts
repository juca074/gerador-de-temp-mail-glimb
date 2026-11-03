export type AccountKey = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};
export type AccountDomain = {
  id: string;
  hostname: string;
  visibility: "private" | "public";
  status: "pending" | "verified";
  token: string;
  createdAt: string;
  verifiedAt: string | null;
};
export type AccountPlan = {
  id: "free";
  name: "Free";
  monthlyRequests: number;
  maxDomains: number;
  maxKeys: number;
};
export type AccountData = {
  user: { displayName: string; email: string };
  plan: AccountPlan;
  usage: { requests: number; period: string };
  keys: AccountKey[];
  domains: AccountDomain[];
};
export const FREE_PLAN: AccountPlan = {
  id: "free",
  name: "Free",
  monthlyRequests: 1000,
  maxDomains: 1,
  maxKeys: 3,
};

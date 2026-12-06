export interface CompanyAccessPrincipal {
  role: string;
  userId: number;
}

export interface CompanyOwnership {
  accountantId: number | null;
  clientUserId: number | null;
}

export function canAccessCompany(
  user: CompanyAccessPrincipal | undefined,
  company: CompanyOwnership,
): boolean {
  return user?.role === "admin" ||
    (user?.role === "accountant" && company.accountantId === user.userId) ||
    (user?.role === "client" && company.clientUserId === user.userId);
}

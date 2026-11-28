export type AssignedRole = 'staff' | 'executive' | 'administrator';

export type EffectiveRole = 'unauthenticated' | AssignedRole;

export type UserAccountStatus = 'active' | 'disabled';

export interface RoleDefinition {
  id: AssignedRole;
  label: string;
  shortDescription: string;
  confidentialFinancialAccess: boolean;
  configurationAccess: boolean;
}

export const ROLE_DEFINITIONS: Record<AssignedRole, RoleDefinition> = {
  administrator: {
    id: 'administrator',
    label: 'Administrator',
    shortDescription:
      'Full access to Home Dashboard, Executive Dashboard, and Management. Can manage users and permissions, configure Tally form URLs, and configure Google Sheets integration.',
    confidentialFinancialAccess: true,
    configurationAccess: true,
  },
  executive: {
    id: 'executive',
    label: 'Executive',
    shortDescription:
      'Access to Home Dashboard, Executive Dashboard, and approved management reports. Cannot modify administrator-level settings unless explicitly authorised.',
    confidentialFinancialAccess: true,
    configurationAccess: false,
  },
  staff: {
    id: 'staff',
    label: 'Staff',
    shortDescription:
      'Access to Home Dashboard operational activity and configured Income/Expense Tally entry links. Cannot access Executive Dashboard or restricted Management settings.',
    confidentialFinancialAccess: false,
    configurationAccess: false,
  },
};

export function normalizeAssignedRole(raw: unknown): AssignedRole {
  if (raw === 'administrator' || raw === 'management') return 'administrator';
  if (raw === 'executive') return 'executive';
  return 'staff';
}

export function getRoleLabel(role: EffectiveRole): string {
  if (role === 'unauthenticated') return 'Not Signed In';
  return ROLE_DEFINITIONS[role].label;
}

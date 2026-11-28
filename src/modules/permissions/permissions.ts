import type { EffectiveRole } from './roles';

export enum Permission {
  VIEW_HOME_DASHBOARD = 'view_home_dashboard',
  USE_TALLY_DATA_ENTRY = 'use_tally_data_entry',
  VIEW_EXECUTIVE_DASHBOARD = 'view_executive_dashboard',
  VIEW_CONFIDENTIAL_FINANCIALS = 'view_confidential_financials',
  ACCESS_MANAGEMENT_AREA = 'access_management_area',
  VIEW_EXECUTIVE_MANAGEMENT_SECTIONS = 'view_executive_management_sections',
  VIEW_TALLY_CONFIG = 'view_tally_config',
  ACCESS_ADMIN_MANAGEMENT = 'access_admin_management',
  MANAGE_TALLY_CONFIG = 'manage_tally_config',
  MANAGE_BUSINESS_CONFIG = 'manage_business_config',
  MANAGE_DATA_SOURCES = 'manage_data_sources',
  MANAGE_KPI_CONFIG = 'manage_kpi_config',
  MANAGE_USERS_AND_ROLES = 'manage_users_and_roles',
}

export type PrimaryAreaId = 'home' | 'executive' | 'management';

const ROLE_PERMISSION_MAP: Record<EffectiveRole, ReadonlySet<Permission>> = {
  unauthenticated: new Set<Permission>(),
  staff: new Set([
    Permission.VIEW_HOME_DASHBOARD,
    Permission.USE_TALLY_DATA_ENTRY,
  ]),
  executive: new Set([
    Permission.VIEW_HOME_DASHBOARD,
    Permission.USE_TALLY_DATA_ENTRY,
    Permission.VIEW_EXECUTIVE_DASHBOARD,
    Permission.VIEW_CONFIDENTIAL_FINANCIALS,
    Permission.ACCESS_MANAGEMENT_AREA,
    Permission.VIEW_EXECUTIVE_MANAGEMENT_SECTIONS,
    Permission.VIEW_TALLY_CONFIG,
  ]),
  administrator: new Set([
    Permission.VIEW_HOME_DASHBOARD,
    Permission.USE_TALLY_DATA_ENTRY,
    Permission.VIEW_EXECUTIVE_DASHBOARD,
    Permission.VIEW_CONFIDENTIAL_FINANCIALS,
    Permission.ACCESS_MANAGEMENT_AREA,
    Permission.VIEW_EXECUTIVE_MANAGEMENT_SECTIONS,
    Permission.VIEW_TALLY_CONFIG,
    Permission.ACCESS_ADMIN_MANAGEMENT,
    Permission.MANAGE_TALLY_CONFIG,
    Permission.MANAGE_BUSINESS_CONFIG,
    Permission.MANAGE_DATA_SOURCES,
    Permission.MANAGE_KPI_CONFIG,
    Permission.MANAGE_USERS_AND_ROLES,
  ]),
};

export function hasPermission(role: EffectiveRole, permission: Permission): boolean {
  return ROLE_PERMISSION_MAP[role].has(permission);
}

export function getAreaRequiredPermission(area: PrimaryAreaId): Permission {
  switch (area) {
    case 'home':
      return Permission.VIEW_HOME_DASHBOARD;
    case 'executive':
      return Permission.VIEW_EXECUTIVE_DASHBOARD;
    case 'management':
      return Permission.ACCESS_MANAGEMENT_AREA;
  }
}

export function canAccessArea(role: EffectiveRole, area: PrimaryAreaId): boolean {
  return hasPermission(role, getAreaRequiredPermission(area));
}

export interface PermissionMatrixRow {
  permission: Permission;
  capability: string;
  area: string;
  staff: boolean;
  executive: boolean;
  administrator: boolean;
}

export const PERMISSION_MATRIX_ROWS: PermissionMatrixRow[] = [
  {
    permission: Permission.VIEW_HOME_DASHBOARD,
    capability: 'Operational KPIs & Activity Visualisations',
    area: 'Home Dashboard',
    staff: true,
    executive: true,
    administrator: true,
  },
  {
    permission: Permission.USE_TALLY_DATA_ENTRY,
    capability: 'Launch Active Income & Expense Tally Forms',
    area: 'Home Dashboard',
    staff: true,
    executive: true,
    administrator: true,
  },
  {
    permission: Permission.VIEW_EXECUTIVE_DASHBOARD,
    capability: 'Executive Dashboard & Performance Oversight',
    area: 'Executive Dashboard',
    staff: false,
    executive: true,
    administrator: true,
  },
  {
    permission: Permission.VIEW_CONFIDENTIAL_FINANCIALS,
    capability: 'Confidential Financial Data & Executive Reports',
    area: 'Executive Dashboard',
    staff: false,
    executive: true,
    administrator: true,
  },
  {
    permission: Permission.VIEW_TALLY_CONFIG,
    capability: 'View Tally Forms Configuration (Read-Only)',
    area: 'Management',
    staff: false,
    executive: true,
    administrator: true,
  },
  {
    permission: Permission.MANAGE_TALLY_CONFIG,
    capability: 'Modify Income & Expense Tally Form URLs & Status',
    area: 'Management',
    staff: false,
    executive: false,
    administrator: true,
  },
  {
    permission: Permission.MANAGE_DATA_SOURCES,
    capability: 'Configure Google Sheets Integration & Sync',
    area: 'Management',
    staff: false,
    executive: false,
    administrator: true,
  },
  {
    permission: Permission.MANAGE_BUSINESS_CONFIG,
    capability: 'Edit Business Configuration & KPI Visibility',
    area: 'Management',
    staff: false,
    executive: false,
    administrator: true,
  },
  {
    permission: Permission.MANAGE_USERS_AND_ROLES,
    capability: 'Manage Users, Roles & System Settings',
    area: 'Management',
    staff: false,
    executive: false,
    administrator: true,
  },
];

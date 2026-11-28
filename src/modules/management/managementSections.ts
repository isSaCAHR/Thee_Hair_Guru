import {
  BookOpen,
  Building2,
  Database,
  FileText,
  Gauge,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Permission } from '../permissions/permissions';

export type ManagementSectionId =
  | 'business-configuration'
  | 'tally-forms'
  | 'data-sources'
  | 'synchronisation'
  | 'user-management'
  | 'access-control'
  | 'kpi-configuration'
  | 'system-settings'
  | 'daily-scripture';

export interface ManagementSectionDefinition {
  id: ManagementSectionId;
  code: string;
  label: string;
  description: string;
  icon: LucideIcon;
  requiredPermission: Permission;
}

export const MANAGEMENT_SECTIONS: readonly ManagementSectionDefinition[] = [
  {
    id: 'business-configuration',
    code: 'A',
    label: 'Business Configuration',
    description: 'Core business identity, operating location in Rwanda, currency, and divisions.',
    icon: Building2,
    requiredPermission: Permission.ACCESS_ADMIN_MANAGEMENT,
  },
  {
    id: 'tally-forms',
    code: 'B',
    label: 'Tally Forms',
    description: 'Configure external Income and Expense Tally form URLs persisted in Firestore.',
    icon: FileText,
    requiredPermission: Permission.VIEW_TALLY_CONFIG,
  },
  {
    id: 'data-sources',
    code: 'C',
    label: 'Data Sources',
    description: 'Master Google Spreadsheet connection (Income_Data & Expesence_Data) and Data Health Monitor.',
    icon: Database,
    requiredPermission: Permission.VIEW_EXECUTIVE_MANAGEMENT_SECTIONS,
  },
  {
    id: 'synchronisation',
    code: 'D',
    label: 'Synchronisation',
    description: 'Manual and scheduled Google Sheets synchronisation engine and sync history.',
    icon: RefreshCw,
    requiredPermission: Permission.ACCESS_ADMIN_MANAGEMENT,
  },
  {
    id: 'user-management',
    code: 'E',
    label: 'User Management',
    description: 'Manage registered user accounts, assigned roles, and account status.',
    icon: Users,
    requiredPermission: Permission.MANAGE_USERS_AND_ROLES,
  },
  {
    id: 'access-control',
    code: 'F',
    label: 'Access Control',
    description: 'Review role-based access boundaries protecting confidential financial views.',
    icon: ShieldCheck,
    requiredPermission: Permission.VIEW_EXECUTIVE_MANAGEMENT_SECTIONS,
  },
  {
    id: 'kpi-configuration',
    code: 'G',
    label: 'KPI Configuration',
    description: 'Manage operational KPI visibility on the Home Dashboard.',
    icon: Gauge,
    requiredPermission: Permission.MANAGE_KPI_CONFIG,
  },
  {
    id: 'system-settings',
    code: 'H',
    label: 'System Settings',
    description: 'Backend store diagnostics, authentication configuration, and governance posture.',
    icon: SlidersHorizontal,
    requiredPermission: Permission.ACCESS_ADMIN_MANAGEMENT,
  },
  {
    id: 'daily-scripture',
    code: 'I',
    label: 'Daily Scripture',
    description: 'Configure and activate the daily scripture displayed in Hive Buzz.',
    icon: BookOpen,
    requiredPermission: Permission.ACCESS_ADMIN_MANAGEMENT,
  },
] as const;

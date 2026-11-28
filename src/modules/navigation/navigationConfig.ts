import { BarChart3, LayoutDashboard, Settings2, type LucideIcon } from 'lucide-react';
import { Permission, type PrimaryAreaId } from '../permissions/permissions';

export interface PrimaryNavigationItem {
  id: PrimaryAreaId;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  requiredPermission: Permission;
  accessLabel: string;
}

export const PRIMARY_NAVIGATION_ITEMS: readonly PrimaryNavigationItem[] = [
  {
    id: 'home',
    label: 'Home Dashboard',
    shortLabel: 'Home',
    description: 'Operational activity overview and Tally data entry links.',
    icon: LayoutDashboard,
    requiredPermission: Permission.VIEW_HOME_DASHBOARD,
    accessLabel: 'All Authenticated Roles',
  },
  {
    id: 'executive',
    label: 'Executive Dashboard',
    shortLabel: 'Executive',
    description: 'Protected financial oversight, performance analytics, and reporting.',
    icon: BarChart3,
    requiredPermission: Permission.VIEW_EXECUTIVE_DASHBOARD,
    accessLabel: 'Executive & Administrator',
  },
  {
    id: 'management',
    label: 'Management',
    shortLabel: 'Management',
    description: 'Central business configuration, Tally links, access control, and system settings.',
    icon: Settings2,
    requiredPermission: Permission.ACCESS_MANAGEMENT_AREA,
    accessLabel: 'Authorised Management',
  },
] as const;

export function getNavigationItemById(id: PrimaryAreaId): PrimaryNavigationItem {
  return (
    PRIMARY_NAVIGATION_ITEMS.find((item) => item.id === id) ?? PRIMARY_NAVIGATION_ITEMS[0]
  );
}

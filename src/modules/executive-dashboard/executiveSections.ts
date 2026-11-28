import {
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  GraduationCap,
  Landmark,
  Scissors,
  SearchCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type ExecutiveSectionId =
  | 'financial-overview'
  | 'income-investigation'
  | 'expense-investigation'
  | 'customer-intelligence'
  | 'salon-performance'
  | 'school-performance'
  | 'staff-accountability'
  | 'transaction-investigation'
  | 'reports-and-downloads';

export interface ExecutiveSectionDefinition {
  id: ExecutiveSectionId;
  label: string;
  icon: LucideIcon;
  summary: string;
  plannedCapabilities: readonly string[];
  requiredModules: readonly string[];
}

export const EXECUTIVE_SECTIONS: readonly ExecutiveSectionDefinition[] = [
  {
    id: 'financial-overview',
    label: 'Financial Overview',
    icon: Landmark,
    summary:
      'Consolidated executive view of income received, expenses paid, net cash movement, and period-over-period growth in RWF.',
    plannedCapabilities: [
      'Total Income Received, Total Expenses Paid, and Net Cash Movement summaries',
      'Salon versus hairdressing school income contribution split',
      'Expense-to-income ratio and period-over-period income growth tracking',
    ],
    requiredModules: ['BI Data Service Layer', 'KPI Calculation Engine'],
  },
  {
    id: 'income-investigation',
    label: 'Income Investigation',
    icon: ArrowDownLeft,
    summary:
      'Revenue attribution across salon services, retail products, home visits, payment methods, and academy tuition.',
    plannedCapabilities: [
      'Revenue trend breakdown by division and service category',
      'Average transaction value and pricing consistency review',
      'Outlier and variance investigation across reporting periods',
    ],
    requiredModules: ['Google Sheets Integration', 'KPI Calculation Engine'],
  },
  {
    id: 'expense-investigation',
    label: 'Expense Investigation',
    icon: ArrowUpRight,
    summary:
      'Cost analysis covering fixed overheads, variable expenses, staff allowances, and departmental spending.',
    plannedCapabilities: [
      'Expense category concentration and trend monitoring',
      'Supplier and recurring expenditure review',
      'Unusual spend flags and budget variance inspection',
    ],
    requiredModules: ['Google Sheets Integration', 'KPI Calculation Engine'],
  },
  {
    id: 'customer-intelligence',
    label: 'Customer Intelligence',
    icon: Users,
    summary:
      'Customer profiles, new versus repeat client trends, visit frequency, and service activity.',
    plannedCapabilities: [
      'New Customer versus Repeat Customer activity trends',
      'Named customer visit frequency and recorded spend summary',
      'Independent service indicator volume across named customer transactions',
    ],
    requiredModules: ['BI Data Service Layer', 'KPI Calculation Engine'],
  },
  {
    id: 'salon-performance',
    label: 'Salon Performance',
    icon: Scissors,
    summary:
      'Service line performance spanning braiding, treatments, washing, styling, retail sales, and home visits.',
    plannedCapabilities: [
      'Service category volume and revenue contribution comparison',
      'In-salon versus mobile home service margin visibility',
      'Peak operating days and floor utilisation analysis',
    ],
    requiredModules: ['Google Sheets Integration', 'KPI Calculation Engine'],
  },
  {
    id: 'school-performance',
    label: 'School Performance',
    icon: GraduationCap,
    summary:
      'Hairdressing school enrollment activity, fee collection tracking, student ledger, and academy performance.',
    plannedCapabilities: [
      'Student intake and academy activity trend monitoring',
      'School tuition and training fee performance overview',
      'Division operating contribution alongside salon operations',
    ],
    requiredModules: ['Google Sheets Integration', 'KPI Calculation Engine'],
  },
  {
    id: 'staff-accountability',
    label: 'Staff Accountability',
    icon: UserCheck,
    summary:
      'Operational and financial accountability across income collections, expense disbursements, and staff allowances.',
    plannedCapabilities: [
      'Service delivery volume attributed per stylist or staff member',
      'Transaction logging completeness and audit review',
      'Discrepancy tracking for executive follow-up',
    ],
    requiredModules: ['Google Sheets Integration', 'KPI Calculation Engine'],
  },
  {
    id: 'transaction-investigation',
    label: 'Transaction Investigation',
    icon: SearchCheck,
    summary:
      'Searchable, filterable ledger of verified income and expense transactions for line-item executive auditing.',
    plannedCapabilities: [
      'Multi-facet filtering by date range, division, type, and staff member',
      'Full line-item inspection without editing source records',
      'Audit trail cross-checks against submission records',
    ],
    requiredModules: ['Google Sheets Integration'],
  },
  {
    id: 'reports-and-downloads',
    label: 'Reports / Downloads',
    icon: FileSpreadsheet,
    summary:
      'Structured executive reporting packs and exportable Excel and PDF reports for leadership review.',
    plannedCapabilities: [
      'Monthly executive PDF financial summaries',
      'Exportable Excel workbooks for accounting and management review',
      'Division performance packs for Salon and Hairdressing School reviews',
    ],
    requiredModules: ['Reporting', 'Google Sheets Integration', 'KPI Calculation Engine'],
  },
] as const;

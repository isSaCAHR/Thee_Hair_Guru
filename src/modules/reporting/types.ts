export type ExecutiveReportId =
  | 'executive_financial_summary'
  | 'salon_school_performance'
  | 'staff_accountability_audit'
  | 'full_transaction_ledger';

export type ReportExportFormat = 'EXCEL' | 'PDF';

export interface ExecutiveReportDefinition {
  id: ExecutiveReportId;
  title: string;
  scope: string;
  formats: readonly ReportExportFormat[];
  requiresConfidentialAccess: true;
  status: 'ready';
}

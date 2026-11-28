import React, { useState } from 'react';
import { CheckCircle2, FileDown, FileSpreadsheet, Info } from 'lucide-react';
import { formatShortDate } from '../../bi-data/dateFilterUtils';
import {
  EXECUTIVE_REPORT_CATALOG,
  downloadExecutiveExcelReport,
  downloadExecutivePdfReport,
  type ReportExportContext,
} from '../../reporting/reportingService';
import type { ExecutiveReportId } from '../../reporting/types';

interface ReportsAndDownloadsSectionProps {
  exportContext: ReportExportContext;
}

export function ReportsAndDownloadsSection({ exportContext }: ReportsAndDownloadsSectionProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDownload = async (reportId: ExecutiveReportId, format: 'EXCEL' | 'PDF') => {
    const key = `${reportId}_${format}`;
    setBusyKey(key);
    setLastFeedback(null);
    try {
      if (format === 'EXCEL') {
        await downloadExecutiveExcelReport(reportId, exportContext);
      } else {
        downloadExecutivePdfReport(reportId, exportContext);
      }
      const def = EXECUTIVE_REPORT_CATALOG.find((item) => item.id === reportId);
      setLastFeedback({
        type: 'success',
        message: `${def?.title ?? 'Report'} (${format === 'EXCEL' ? '.xlsx' : '.pdf'}) downloaded for ${formatShortDate(
          exportContext.dateRange.startDate
        )} to ${formatShortDate(exportContext.dateRange.endDate)}.`,
      });
    } catch (err) {
      setLastFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? `Report export failed: ${err.message}`
            : 'Unable to generate the requested report file.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Export Scope Banner */}
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Active Report Scope
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            All Excel (.xlsx) and PDF downloads reflect the selected reporting period:{' '}
            <span className="font-mono font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
              {formatShortDate(exportContext.dateRange.startDate)} –{' '}
              {formatShortDate(exportContext.dateRange.endDate)}
            </span>
            .
          </p>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
            Included records: {exportContext.filteredIncome.length.toLocaleString()} income records ·{' '}
            {exportContext.filteredExpenses.length.toLocaleString()} expense records
          </p>
        </div>

        <div className="text-xs text-neutral-700 dark:text-neutral-200 bg-[#FBF8EE]/70 dark:bg-[#D4AF37]/10 border border-[#C9A227]/40 dark:border-[#D4AF37]/30 rounded-md px-3.5 py-2.5 max-w-sm">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0 mt-0.5" />
            <span>
              {exportContext.dataMode === 'sample_development'
                ? 'Sample data is active. Exported reports are labelled as sample data.'
                : 'Live business data is active and included in generated reports.'}
            </span>
          </div>
        </div>
      </div>

      {lastFeedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-xs flex items-center gap-2 ${
            lastFeedback.type === 'success'
              ? 'bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border-[#C9A227]/50 dark:border-[#D4AF37]/40 text-[#0A0A0A] dark:text-[#FAFAFA]'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              lastFeedback.type === 'success'
                ? 'text-[#8A690E] dark:text-[#E5C158]'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          />
          <span>{lastFeedback.message}</span>
        </div>
      )}

      {/* Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {EXECUTIVE_REPORT_CATALOG.map((report) => {
          const excelBusy = busyKey === `${report.id}_EXCEL`;
          const pdfBusy = busyKey === `${report.id}_PDF`;

          return (
            <article
              key={report.id}
              className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 hover:border-[#C9A227]/55 dark:hover:border-[#D4AF37]/50 transition-colors rounded-lg p-5 flex flex-col justify-between gap-5"
            >
              <div>
                <h4 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                  {report.title}
                </h4>
                <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {report.scope}
                </p>
              </div>

              <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  Formats: {report.formats.join(' · ')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleDownload(report.id, 'EXCEL')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
                    {excelBusy ? 'Building...' : 'Download Excel'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleDownload(report.id, 'PDF')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A]" />
                    {pdfBusy ? 'Building...' : 'Download PDF'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

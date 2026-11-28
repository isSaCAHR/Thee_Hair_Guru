import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Search,
  X,
} from 'lucide-react';
import { formatRwf, formatShortDate } from '../../bi-data/dateFilterUtils';
import {
  downloadExecutiveExcelReport,
  downloadExecutivePdfReport,
  type ReportExportContext,
} from '../../reporting/reportingService';
import type { SectionHPrefillFilter, TransactionDrillDownRequest } from '../drillDownTypes';

interface TransactionDrillDownDrawerProps {
  request: TransactionDrillDownRequest | null;
  exportContext: ReportExportContext;
  onClose: () => void;
  onOpenInTransactionInvestigation: (prefill: Omit<SectionHPrefillFilter, 'nonce'>) => void;
}

const INITIAL_VISIBLE = 30;

export function TransactionDrillDownDrawer({
  request,
  exportContext,
  onClose,
  onOpenInTransactionInvestigation,
}: TransactionDrillDownDrawerProps) {
  const [activeTab, setActiveTab] = useState<'income' | 'expense'>('income');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  useEffect(() => {
    if (!request) return;
    setActiveTab(request.ledger === 'expense' ? 'expense' : 'income');
    setSearchQuery('');
    setExpandedId(null);
    setVisibleCount(INITIAL_VISIBLE);
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [request, onClose]);

  const incomeRows = request?.incomeRecords ?? [];
  const expenseRows = request?.expenseRecords ?? [];

  const q = searchQuery.trim().toLowerCase();

  const filteredIncome = useMemo(() => {
    const sorted = [...incomeRows].sort((a, b) =>
      (b.datePaymentReceived ?? '').localeCompare(a.datePaymentReceived ?? '')
    );
    if (!q) return sorted;
    return sorted.filter((r) =>
      [
        r.submissionId,
        r.datePaymentReceived ?? '',
        r.businessActivity,
        r.customerName,
        r.studentName,
        r.servicesSummary,
        r.hairstyleOrBraidType,
        r.productAccessoryName,
        r.whoReceivedPayment,
        r.paymentMethod,
        r.paymentType,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [incomeRows, q]);

  const filteredExpenses = useMemo(() => {
    const sorted = [...expenseRows].sort((a, b) =>
      (b.dateOfExpense ?? '').localeCompare(a.dateOfExpense ?? '')
    );
    if (!q) return sorted;
    return sorted.filter((r) =>
      [
        r.submissionId,
        r.dateOfExpense ?? '',
        r.expenseType,
        r.fixedExpenseCategory,
        r.otherExpenseCategory,
        r.allowancePurpose,
        r.allowanceRecipient,
        r.businessDepartment,
        r.paidBy,
        r.recipient,
        r.paymentMethod,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [expenseRows, q]);

  if (!request) return null;

  const incomeSumRwf = incomeRows.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0);
  const incomeValidAmountCount = incomeRows.filter((r) => r.amountReceivedRwf !== null).length;
  const expenseSumRwf = expenseRows.reduce((s, r) => s + (r.amountPaidRwf ?? 0), 0);
  const expenseValidAmountCount = expenseRows.filter((r) => r.amountPaidRwf !== null).length;
  const netCashMovementRwf = incomeSumRwf - expenseSumRwf;

  const activeRowsCount =
    activeTab === 'income' ? filteredIncome.length : filteredExpenses.length;

  const handleExportScoped = async (format: 'excel' | 'pdf') => {
    setExporting(format);
    try {
      const scopedCtx: ReportExportContext = {
        ...exportContext,
        filteredIncome: request.ledger === 'expense' ? [] : incomeRows,
        filteredExpenses: request.ledger === 'income' ? [] : expenseRows,
      };
      if (format === 'excel') {
        await downloadExecutiveExcelReport('full_transaction_ledger', scopedCtx);
      } else {
        downloadExecutivePdfReport('full_transaction_ledger', scopedCtx);
      }
    } finally {
      setExporting(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drilldown-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#141416] h-full border-l border-neutral-200 dark:border-neutral-800 flex flex-col overflow-hidden">
        {/* Top Drawer Header */}
        <header className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#D4AF37]">
              Transaction Breakdown · {formatShortDate(exportContext.dateRange.startDate)} –{' '}
              {formatShortDate(exportContext.dateRange.endDate)}
            </p>
            <h2
              id="drilldown-drawer-title"
              className="mt-1 text-base sm:text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] leading-snug"
            >
              {request.title}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
              {request.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction drill-down"
            className="p-2 text-neutral-500 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Summary Strip */}
        <div className="px-6 py-3.5 bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
          {request.ledger !== 'expense' && (
            <div>
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Income ({incomeRows.length.toLocaleString()} transaction
                {incomeRows.length === 1 ? '' : 's'})
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#8A690E] dark:text-[#E5C158]">
                {formatRwf(incomeSumRwf)}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                {incomeValidAmountCount.toLocaleString()} with recorded amount
              </p>
            </div>
          )}

          {request.ledger !== 'income' && (
            <div>
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Expenses ({expenseRows.length.toLocaleString()} transaction
                {expenseRows.length === 1 ? '' : 's'})
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {formatRwf(expenseSumRwf)}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                {expenseValidAmountCount.toLocaleString()} with recorded amount
              </p>
            </div>
          )}

          {request.ledger === 'both' ? (
            <div>
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Net Cash Movement
              </p>
              <p
                className={`mt-0.5 font-mono tabular-nums text-base font-semibold ${
                  netCashMovementRwf >= 0
                    ? 'text-[#8A690E] dark:text-[#E5C158]'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatRwf(netCashMovementRwf)}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Income Received minus Expenses Paid
              </p>
            </div>
          ) : (
            <div>
              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                Average Amount
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {request.ledger === 'income'
                  ? incomeValidAmountCount > 0
                    ? formatRwf(Math.round(incomeSumRwf / incomeValidAmountCount))
                    : 'Data not available'
                  : expenseValidAmountCount > 0
                    ? formatRwf(Math.round(expenseSumRwf / expenseValidAmountCount))
                    : 'Data not available'}
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Across valid transactions
              </p>
            </div>
          )}
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {request.ledger === 'both' && (
              <div className="inline-flex border border-neutral-200 dark:border-neutral-700 rounded-md p-0.5 bg-neutral-50 dark:bg-[#1B1B1F]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('income');
                    setExpandedId(null);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'income'
                      ? 'bg-[#0A0A0A] text-white dark:bg-[#D4AF37] dark:text-[#0A0A0A]'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white'
                  }`}
                >
                  Income ({incomeRows.length.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('expense');
                    setExpandedId(null);
                    setVisibleCount(INITIAL_VISIBLE);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'expense'
                      ? 'bg-[#0A0A0A] text-white dark:bg-[#D4AF37] dark:text-[#0A0A0A]'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white'
                  }`}
                >
                  Expenses ({expenseRows.length.toLocaleString()})
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(INITIAL_VISIBLE);
                }}
                placeholder="Search these transactions…"
                className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md w-56 text-[#0A0A0A] dark:text-[#FAFAFA] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExportScoped('excel')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
              <span>{exporting === 'excel' ? 'Exporting…' : 'Excel'}</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExportScoped('pdf')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
              <span>{exporting === 'pdf' ? 'Building…' : 'PDF'}</span>
            </button>
            {request.sectionHLink && (
              <button
                type="button"
                onClick={() => {
                  if (request.sectionHLink) {
                    onOpenInTransactionInvestigation(request.sectionHLink);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] rounded-md cursor-pointer whitespace-nowrap"
              >
                <span>Open Full Ledger</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A]" />
              </button>
            )}
          </div>
        </div>

        {/* Underlying Transaction Table */}
        <div className="flex-1 overflow-y-auto">
          {activeRowsCount === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No matching transactions found for this selection.
            </div>
          ) : activeTab === 'income' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 z-10">
                  <tr className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 pl-4 pr-2 w-8" aria-label="Expand details" />
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Reference</th>
                    <th className="py-2.5 px-3">Activity &amp; Services</th>
                    <th className="py-2.5 px-3">Customer / Student</th>
                    <th className="py-2.5 px-3">Received By</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                  {filteredIncome.slice(0, visibleCount).map((row) => {
                    const isOpen = expandedId === row.submissionId;
                    return (
                      <React.Fragment key={row.submissionId}>
                        <tr
                          onClick={() => setExpandedId(isOpen ? null : row.submissionId)}
                          className="hover:bg-neutral-50 dark:hover:bg-[#1B1B1F]/70 cursor-pointer"
                        >
                          <td className="py-2.5 pl-4 pr-2 text-neutral-400">
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                            {row.datePaymentReceived
                              ? formatShortDate(row.datePaymentReceived)
                              : 'Data not available'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                            {row.submissionId}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA] block">
                              {row.businessActivity || 'Unspecified'}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block max-w-[220px] truncate">
                              {row.servicesSummary ||
                                row.hairstyleOrBraidType ||
                                row.productAccessoryName ||
                                '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-neutral-800 dark:text-neutral-200 block">
                              {row.customerName || row.studentName || '—'}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {row.paymentMethod || '—'}
                              {row.paymentType ? ` · ${row.paymentType}` : ''}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                            {row.whoReceivedPayment || '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                            {row.amountReceivedRwf !== null
                              ? formatRwf(row.amountReceivedRwf)
                              : 'Data not available'}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-neutral-50/90 dark:bg-[#1B1B1F]">
                            <td colSpan={7} className="px-6 py-3.5">
                              <p className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 mb-2">
                                Transaction Details
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 text-[11px]">
                                {Object.entries(row.rawFields).map(([k, v]) => (
                                  <div key={k} className="min-w-0">
                                    <span
                                      className="text-neutral-500 dark:text-neutral-400 block truncate"
                                      title={k}
                                    >
                                      {k}
                                    </span>
                                    <span className="font-mono text-neutral-800 dark:text-neutral-200 break-words">
                                      {v || '—'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-200 dark:border-neutral-800 z-10">
                  <tr className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 pl-4 pr-2 w-8" aria-label="Expand details" />
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Reference</th>
                    <th className="py-2.5 px-3">Type &amp; Category</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Paid By / Recipient</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                  {filteredExpenses.slice(0, visibleCount).map((row) => {
                    const isOpen = expandedId === row.submissionId;
                    const category =
                      row.fixedExpenseCategory ||
                      row.otherExpenseCategory ||
                      row.allowancePurpose ||
                      '—';
                    const effectiveRecipient = row.allowanceRecipient || row.recipient || '—';
                    return (
                      <React.Fragment key={row.submissionId}>
                        <tr
                          onClick={() => setExpandedId(isOpen ? null : row.submissionId)}
                          className="hover:bg-neutral-50 dark:hover:bg-[#1B1B1F]/70 cursor-pointer"
                        >
                          <td className="py-2.5 pl-4 pr-2 text-neutral-400">
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                            {row.dateOfExpense
                              ? formatShortDate(row.dateOfExpense)
                              : 'Data not available'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                            {row.submissionId}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA] block">
                              {row.expenseType || 'Unspecified'}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {category}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                            {row.businessDepartment || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="text-neutral-800 dark:text-neutral-200 block">
                              {row.paidBy || '—'}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              To: {effectiveRecipient} · {row.paymentMethod || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                            {row.amountPaidRwf !== null
                              ? formatRwf(row.amountPaidRwf)
                              : 'Data not available'}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-neutral-50/90 dark:bg-[#1B1B1F]">
                            <td colSpan={7} className="px-6 py-3.5">
                              <p className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 mb-2">
                                Transaction Details
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-2 text-[11px]">
                                {Object.entries(row.rawFields).map(([k, v]) => (
                                  <div key={k} className="min-w-0">
                                    <span
                                      className="text-neutral-500 dark:text-neutral-400 block truncate"
                                      title={k}
                                    >
                                      {k}
                                    </span>
                                    <span className="font-mono text-neutral-800 dark:text-neutral-200 break-words">
                                      {v || '—'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeRowsCount > visibleCount && (
            <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] flex items-center justify-between text-xs">
              <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
                Showing {visibleCount.toLocaleString()} of {activeRowsCount.toLocaleString()}{' '}
                records
              </span>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + INITIAL_VISIBLE)}
                className="px-3 py-1.5 font-medium text-neutral-700 dark:text-neutral-200 bg-white dark:bg-[#141416] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md cursor-pointer"
              >
                Load {Math.min(INITIAL_VISIBLE, activeRowsCount - visibleCount)} More
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

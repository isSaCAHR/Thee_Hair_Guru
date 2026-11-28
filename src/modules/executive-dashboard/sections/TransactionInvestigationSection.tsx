import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Search,
} from 'lucide-react';
import { formatRwf, formatShortDate } from '../../bi-data/dateFilterUtils';
import type { ExpenseRecord, IncomeRecord } from '../../bi-data/types';
import {
  downloadExecutiveExcelReport,
  downloadExecutivePdfReport,
  type ReportExportContext,
} from '../../reporting/reportingService';
import type { SectionHPrefillFilter } from '../drillDownTypes';

interface TransactionInvestigationSectionProps {
  incomeRecords: IncomeRecord[];
  expenseRecords: ExpenseRecord[];
  exportContext: ReportExportContext;
  prefillFilter?: SectionHPrefillFilter | null;
  onClearPrefill?: () => void;
}

type LedgerTab = 'income' | 'expense';
type SortMode = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

const PAGE_SIZE = 25;

export function TransactionInvestigationSection({
  incomeRecords,
  expenseRecords,
  exportContext,
  prefillFilter,
  onClearPrefill,
}: TransactionInvestigationSectionProps) {
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('income');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isExporting, setIsExporting] = useState<'excel' | 'pdf' | null>(null);
  const [activeOriginLabel, setActiveOriginLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!prefillFilter) return;
    setLedgerTab(prefillFilter.tab);
    setSearchQuery(prefillFilter.search ?? '');
    setCategoryFilter(prefillFilter.category ?? 'ALL');
    setStaffFilter(prefillFilter.staff ?? 'ALL');
    setPaymentMethodFilter(prefillFilter.paymentMethod ?? 'ALL');
    setMinAmount('');
    setMaxAmount('');
    setExpandedId(null);
    setVisibleCount(PAGE_SIZE);
    setActiveOriginLabel(prefillFilter.originLabel ?? null);
  }, [prefillFilter]);

  const switchLedgerTab = (next: LedgerTab) => {
    setLedgerTab(next);
    setCategoryFilter('ALL');
    setStaffFilter('ALL');
    setPaymentMethodFilter('ALL');
    setExpandedId(null);
    setVisibleCount(PAGE_SIZE);
    setActiveOriginLabel(null);
    onClearPrefill?.();
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setStaffFilter('ALL');
    setPaymentMethodFilter('ALL');
    setMinAmount('');
    setMaxAmount('');
    setSortMode('date_desc');
    setVisibleCount(PAGE_SIZE);
    setActiveOriginLabel(null);
    onClearPrefill?.();
  };

  const filterOptions = useMemo(() => {
    if (ledgerTab === 'income') {
      const categories = Array.from(
        new Set(incomeRecords.map((r) => r.businessActivity).filter(Boolean))
      ).sort();
      const staff = Array.from(
        new Set(incomeRecords.map((r) => r.whoReceivedPayment).filter(Boolean))
      ).sort();
      const methods = Array.from(
        new Set(incomeRecords.map((r) => r.paymentMethod).filter(Boolean))
      ).sort();
      return { categories, staff, methods };
    }
    const categories = Array.from(
      new Set(expenseRecords.map((r) => r.expenseType).filter(Boolean))
    ).sort();
    const staff = Array.from(new Set(expenseRecords.map((r) => r.paidBy).filter(Boolean))).sort();
    const methods = Array.from(
      new Set(expenseRecords.map((r) => r.paymentMethod).filter(Boolean))
    ).sort();
    return { categories, staff, methods };
  }, [ledgerTab, incomeRecords, expenseRecords]);

  const parsedMin = minAmount.trim() !== '' ? Number(minAmount) : null;
  const parsedMax = maxAmount.trim() !== '' ? Number(maxAmount) : null;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredIncome = useMemo(() => {
    const list = incomeRecords.filter((r) => {
      if (categoryFilter !== 'ALL' && r.businessActivity !== categoryFilter) return false;
      if (staffFilter !== 'ALL' && r.whoReceivedPayment !== staffFilter) return false;
      if (paymentMethodFilter !== 'ALL' && r.paymentMethod !== paymentMethodFilter) return false;
      if (
        parsedMin !== null &&
        Number.isFinite(parsedMin) &&
        (r.amountReceivedRwf === null || r.amountReceivedRwf < parsedMin)
      ) {
        return false;
      }
      if (
        parsedMax !== null &&
        Number.isFinite(parsedMax) &&
        (r.amountReceivedRwf === null || r.amountReceivedRwf > parsedMax)
      ) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
          r.submissionId,
          r.datePaymentReceived ?? '',
          r.businessActivity,
          r.servicesSummary,
          r.hairstyleOrBraidType,
          r.productAccessoryName,
          r.customerName,
          r.studentName,
          r.whoReceivedPayment,
          r.paymentMethod,
          r.paymentType,
          r.additionalNotes,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const da = a.datePaymentReceived ?? '';
      const db = b.datePaymentReceived ?? '';
      const aa = a.amountReceivedRwf ?? -Infinity;
      const ab = b.amountReceivedRwf ?? -Infinity;
      if (sortMode === 'date_asc') return da.localeCompare(db);
      if (sortMode === 'amount_desc') return ab - aa;
      if (sortMode === 'amount_asc') return aa - ab;
      return db.localeCompare(da);
    });
  }, [
    incomeRecords,
    categoryFilter,
    staffFilter,
    paymentMethodFilter,
    parsedMin,
    parsedMax,
    normalizedQuery,
    sortMode,
  ]);

  const filteredExpenses = useMemo(() => {
    const list = expenseRecords.filter((r) => {
      if (categoryFilter !== 'ALL' && r.expenseType !== categoryFilter) return false;
      if (staffFilter !== 'ALL' && r.paidBy !== staffFilter) return false;
      if (paymentMethodFilter !== 'ALL' && r.paymentMethod !== paymentMethodFilter) return false;
      if (
        parsedMin !== null &&
        Number.isFinite(parsedMin) &&
        (r.amountPaidRwf === null || r.amountPaidRwf < parsedMin)
      ) {
        return false;
      }
      if (
        parsedMax !== null &&
        Number.isFinite(parsedMax) &&
        (r.amountPaidRwf === null || r.amountPaidRwf > parsedMax)
      ) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = [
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
          r.whatExactlyPaidFor,
          r.whatExactlyPurchased,
          r.additionalNotes,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const da = a.dateOfExpense ?? '';
      const db = b.dateOfExpense ?? '';
      const aa = a.amountPaidRwf ?? -Infinity;
      const ab = b.amountPaidRwf ?? -Infinity;
      if (sortMode === 'date_asc') return da.localeCompare(db);
      if (sortMode === 'amount_desc') return ab - aa;
      if (sortMode === 'amount_asc') return aa - ab;
      return db.localeCompare(da);
    });
  }, [
    expenseRecords,
    categoryFilter,
    staffFilter,
    paymentMethodFilter,
    parsedMin,
    parsedMax,
    normalizedQuery,
    sortMode,
  ]);

  const activeTotalCount =
    ledgerTab === 'income' ? filteredIncome.length : filteredExpenses.length;
  const activeTotalAmountRwf =
    ledgerTab === 'income'
      ? filteredIncome.reduce((s, r) => s + (r.amountReceivedRwf ?? 0), 0)
      : filteredExpenses.reduce((s, r) => s + (r.amountPaidRwf ?? 0), 0);

  const handleExportFiltered = async (format: 'excel' | 'pdf') => {
    setIsExporting(format);
    try {
      const scopedCtx: ReportExportContext = {
        ...exportContext,
        filteredIncome: ledgerTab === 'income' ? filteredIncome : exportContext.filteredIncome,
        filteredExpenses:
          ledgerTab === 'expense' ? filteredExpenses : exportContext.filteredExpenses,
      };
      if (format === 'excel') {
        await downloadExecutiveExcelReport('full_transaction_ledger', scopedCtx);
      } else {
        downloadExecutivePdfReport('full_transaction_ledger', scopedCtx);
      }
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="space-y-4">
      {activeOriginLabel && (
        <div className="bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border border-[#C9A227]/45 dark:border-[#D4AF37]/30 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700 dark:text-neutral-200">
          <span>
            Filtered view:{' '}
            <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {activeOriginLabel}
            </span>
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-white font-medium cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Clear filter
          </button>
        </div>
      )}

      {/* Ledger Selector & Quick Filtered Export Bar */}
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex border border-neutral-200 dark:border-neutral-700 rounded-md p-0.5 bg-neutral-50 dark:bg-[#1B1B1F] self-start">
            <button
              type="button"
              onClick={() => switchLedgerTab('income')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                ledgerTab === 'income'
                  ? 'bg-[#0A0A0A] text-white dark:bg-[#D4AF37] dark:text-[#0A0A0A]'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              Income ({incomeRecords.length.toLocaleString()})
            </button>
            <button
              type="button"
              onClick={() => switchLedgerTab('expense')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                ledgerTab === 'expense'
                  ? 'bg-[#0A0A0A] text-white dark:bg-[#D4AF37] dark:text-[#0A0A0A]'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white'
              }`}
            >
              Expenses ({expenseRecords.length.toLocaleString()})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isExporting !== null}
              onClick={() => void handleExportFiltered('excel')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
              {isExporting === 'excel' ? 'Generating Excel...' : 'Export Excel (.xlsx)'}
            </button>
            <button
              type="button"
              disabled={isExporting !== null}
              onClick={() => void handleExportFiltered('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white dark:text-[#0A0A0A] bg-[#0A0A0A] dark:bg-[#D4AF37] hover:bg-neutral-800 dark:hover:bg-[#E5C158] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A]" />
              {isExporting === 'pdf' ? 'Generating PDF...' : 'Export PDF'}
            </button>
          </div>
        </div>

        {/* Multi-Facet Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-800">
          <div className="sm:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={
                ledgerTab === 'income'
                  ? 'Search reference, customer, student, style, product...'
                  : 'Search reference, type, category, recipient...'
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-[#0A0A0A] dark:text-[#FAFAFA] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#C9A227]/20 focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
            />
          </div>

          <select
            aria-label={ledgerTab === 'income' ? 'Filter by Business Activity' : 'Filter by Expense Type'}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          >
            <option value="ALL">
              {ledgerTab === 'income' ? 'All Business Activities' : 'All Expense Types'}
            </option>
            {filterOptions.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label={ledgerTab === 'income' ? 'Filter by Staff Collector' : 'Filter by Staff Payer'}
            value={staffFilter}
            onChange={(e) => {
              setStaffFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          >
            <option value="ALL">
              {ledgerTab === 'income' ? 'All Staff Collectors' : 'All Staff Payers'}
            </option>
            {filterOptions.staff.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Payment Method"
            value={paymentMethodFilter}
            onChange={(e) => {
              setPaymentMethodFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          >
            <option value="ALL">All Payment Methods</option>
            {filterOptions.methods.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort transactions"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          >
            <option value="date_desc">Date: Newest First</option>
            <option value="date_asc">Date: Oldest First</option>
            <option value="amount_desc">Amount: High to Low</option>
            <option value="amount_asc">Amount: Low to High</option>
          </select>
        </div>

        {/* Amount Range + Filter Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">Amount (RWF):</span>
            <input
              type="number"
              min={0}
              value={minAmount}
              onChange={(e) => {
                setMinAmount(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Min"
              aria-label="Minimum amount in RWF"
              className="w-24 px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-[#0A0A0A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
            />
            <span className="text-neutral-400">–</span>
            <input
              type="number"
              min={0}
              value={maxAmount}
              onChange={(e) => {
                setMaxAmount(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Max"
              aria-label="Maximum amount in RWF"
              className="w-24 px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md text-[#0A0A0A] dark:text-[#FAFAFA] focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
            />
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="text-xs text-neutral-600 dark:text-neutral-300 font-mono tabular-nums">
            Showing{' '}
            <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {activeTotalCount.toLocaleString()}
            </span>{' '}
            record{activeTotalCount === 1 ? '' : 's'} · Sum:{' '}
            <span className="font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {formatRwf(activeTotalAmountRwf)}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Transaction Ledger Table */}
      <section className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        {activeTotalCount === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500 dark:text-neutral-400">
            No transactions match the current search and filter criteria.
          </div>
        ) : ledgerTab === 'income' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 pl-4 pr-2 w-8" aria-label="Inspect row" />
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Activity &amp; Services</th>
                  <th className="py-2.5 px-3">Customer / Student</th>
                  <th className="py-2.5 px-3">Received By</th>
                  <th className="py-2.5 px-3">Method &amp; Type</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {filteredIncome.slice(0, visibleCount).map((row) => {
                  const isOpen = expandedId === row.submissionId;
                  return (
                    <React.Fragment key={row.submissionId}>
                      <tr className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10">
                        <td className="py-2.5 pl-4 pr-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : row.submissionId)}
                            aria-label={`Inspect transaction ${row.submissionId}`}
                            className="p-1 text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white rounded cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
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
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block max-w-xs truncate">
                            {row.servicesSummary || row.hairstyleOrBraidType || row.productAccessoryName || '—'}
                            {row.serviceLocation ? ` · ${row.serviceLocation}` : ''}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-neutral-800 dark:text-neutral-200 block">
                            {row.customerName || row.studentName || '—'}
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {row.customerType || (row.studentName ? 'Student' : '—')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                          {row.whoReceivedPayment || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-neutral-800 dark:text-neutral-200 block">
                            {row.paymentMethod || '—'}
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {row.paymentType || '—'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#8A690E] dark:text-[#E5C158] whitespace-nowrap">
                          {row.amountReceivedRwf !== null
                            ? formatRwf(row.amountReceivedRwf)
                            : 'Data not available'}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-neutral-50/90 dark:bg-[#1B1B1F]">
                          <td colSpan={8} className="px-6 py-3.5">
                            <p className="text-[11px] font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] mb-2">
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
                                  <span className="font-mono text-[#0A0A0A] dark:text-neutral-200 break-words">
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
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 pl-4 pr-2 w-8" aria-label="Inspect row" />
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Type &amp; Category</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Paid By</th>
                  <th className="py-2.5 px-3">Recipient &amp; Method</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                {filteredExpenses.slice(0, visibleCount).map((row) => {
                  const isOpen = expandedId === row.submissionId;
                  const detailCategory =
                    row.fixedExpenseCategory ||
                    row.otherExpenseCategory ||
                    row.allowancePurpose ||
                    '—';
                  const effectiveRecipient = row.allowanceRecipient || row.recipient || '—';

                  return (
                    <React.Fragment key={row.submissionId}>
                      <tr className="hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10">
                        <td className="py-2.5 pl-4 pr-2">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : row.submissionId)}
                            aria-label={`Inspect transaction ${row.submissionId}`}
                            className="p-1 text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white rounded cursor-pointer"
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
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
                            {detailCategory}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                          {row.businessDepartment || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                          {row.paidBy || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-neutral-800 dark:text-neutral-200 block">
                            {effectiveRecipient}
                          </span>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {row.paymentMethod || '—'}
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
                          <td colSpan={8} className="px-6 py-3.5">
                            <p className="text-[11px] font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] mb-2">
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
                                  <span className="font-mono text-[#0A0A0A] dark:text-neutral-200 break-words">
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

        {activeTotalCount > visibleCount && (
          <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] flex items-center justify-between text-xs">
            <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
              Displaying {visibleCount.toLocaleString()} of {activeTotalCount.toLocaleString()}{' '}
              transactions
            </span>
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="px-3 py-1.5 font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#141416] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md cursor-pointer"
            >
              Load {Math.min(PAGE_SIZE, activeTotalCount - visibleCount)} More
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

import React, { useState } from 'react';
import {
  AlertCircle,
  Banknote,
  ExternalLink,
  Receipt,
  Settings2,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, Permission } from '../permissions/permissions';
import { useTallyConfig } from '../tally-config/TallyConfigContext';
import type { TallyFormKey } from '../tally-config/types';

interface DataEntryActionsProps {
  onOpenTallySettings?: () => void;
}

interface NoticeState {
  formKey: TallyFormKey;
  reason: 'unconfigured' | 'inactive';
}

export function DataEntryActions({ onOpenTallySettings }: DataEntryActionsProps) {
  const { forms, isLoading, error } = useTallyConfig();
  const { effectiveRole } = useAuth();
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const canConfigureTally = hasPermission(effectiveRole, Permission.MANAGE_TALLY_CONFIG);

  const incomeReady = forms.income.configured && forms.income.isActive;
  const expenseReady = forms.expense.configured && forms.expense.isActive;

  const handleUnavailableClick = (formKey: TallyFormKey) => {
    const record = forms[formKey];
    setNotice({
      formKey,
      reason: record.configured && !record.isActive ? 'inactive' : 'unconfigured',
    });
  };

  return (
    <section
      aria-labelledby="data-entry-heading"
      className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="data-entry-heading"
            className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]"
          >
            Daily Transaction Entry
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Record salon services, retail product sales, school fees, or operating expenses.
          </p>
        </div>

        {/* Prominent Desktop & Mobile-Friendly Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:flex lg:items-center shrink-0">
          {incomeReady ? (
            <a
              href={forms.income.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setNotice(null)}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 text-sm font-semibold tracking-[0.02em] text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
            >
              <Banknote className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>RECORD INCOME</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleUnavailableClick('income')}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 text-sm font-semibold tracking-[0.02em] text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] active:scale-[0.98] disabled:opacity-60 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
            >
              <Banknote className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>RECORD INCOME</span>
            </button>
          )}

          {expenseReady ? (
            <a
              href={forms.expense.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setNotice(null)}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 text-sm font-semibold tracking-[0.02em] text-white bg-[#0A0A0A] hover:bg-neutral-800 dark:bg-[#1E1E22] dark:hover:bg-[#27272C] dark:border dark:border-neutral-700 active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
            >
              <Receipt className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden="true" />
              <span>RECORD EXPENSE</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleUnavailableClick('expense')}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-5 py-2.5 text-sm font-semibold tracking-[0.02em] text-white bg-[#0A0A0A] hover:bg-neutral-800 dark:bg-[#1E1E22] dark:hover:bg-[#27272C] dark:border dark:border-neutral-700 active:scale-[0.98] disabled:opacity-60 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
            >
              <Receipt className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden="true" />
              <span>RECORD EXPENSE</span>
            </button>
          )}
        </div>
      </div>

      {/* Quiet form availability status */}
      <div className="mt-3.5 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
        <span>
          Income Form:{' '}
          <strong
            className={
              incomeReady
                ? 'text-[#8A690E] dark:text-[#E5C158] font-medium'
                : 'text-neutral-700 dark:text-neutral-300 font-medium'
            }
          >
            {isLoading
              ? 'Loading…'
              : incomeReady
                ? 'Active'
                : forms.income.configured
                  ? 'Inactive'
                  : 'Not configured'}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Expense Form:{' '}
          <strong
            className={
              expenseReady
                ? 'text-[#8A690E] dark:text-[#E5C158] font-medium'
                : 'text-neutral-700 dark:text-neutral-300 font-medium'
            }
          >
            {isLoading
              ? 'Loading…'
              : expenseReady
                ? 'Active'
                : forms.expense.configured
                  ? 'Inactive'
                  : 'Not configured'}
          </strong>
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-400"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mt-4 pt-4 border-t border-[#C9A227]/45 dark:border-[#D4AF37]/30 bg-[#FBF8EE] dark:bg-[#D4AF37]/10 -mx-5 -mb-5 px-5 py-4 rounded-b-lg flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] mt-0.5 shrink-0" />
            <div className="text-sm text-neutral-800 dark:text-neutral-200">
              <p className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                {notice.reason === 'inactive'
                  ? notice.formKey === 'income'
                    ? 'The Record Income form is currently inactive.'
                    : 'The Record Expense form is currently inactive.'
                  : notice.formKey === 'income'
                    ? 'The Record Income form has not yet been configured.'
                    : 'The Record Expense form has not yet been configured.'}
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {notice.reason === 'inactive'
                  ? 'An administrator can reactivate this form under Management → Tally Forms.'
                  : 'Please ask an administrator to configure this form link under Management → Tally Forms.'}
              </p>
              {canConfigureTally && onOpenTallySettings && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    onOpenTallySettings();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A690E] dark:text-[#E5C158] hover:text-[#0A0A0A] dark:hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Go to Management → Tally Forms
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-[#0A0A0A] dark:hover:text-white rounded cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </section>
  );
}

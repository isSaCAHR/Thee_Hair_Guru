import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  BookOpen,
  ExternalLink,
  Receipt,
  Scissors,
  Settings2,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useDailyScripture } from '../daily-scripture/DailyScriptureContext';
import { hasPermission, Permission } from '../permissions/permissions';
import { useTallyConfig } from '../tally-config/TallyConfigContext';
import type { TallyFormKey } from '../tally-config/types';

interface HiveBuzzWidgetProps {
  onNavigateToTallySettings?: () => void;
}

interface UnavailableNotice {
  formKey: TallyFormKey;
  reason: 'unconfigured' | 'inactive';
}

export function HiveBuzzWidget({ onNavigateToTallySettings }: HiveBuzzWidgetProps) {
  const { effectiveRole } = useAuth();
  const { forms } = useTallyConfig();
  const { scripture, isLoading: isScriptureLoading } = useDailyScripture();

  const [menuOpen, setMenuOpen] = useState(false);
  const [scriptureModalOpen, setScriptureModalOpen] = useState(false);
  const [unavailableNotice, setUnavailableNotice] = useState<UnavailableNotice | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const incomeReady = forms.income.configured && forms.income.isActive;
  const expenseReady = forms.expense.configured && forms.expense.isActive;
  const canConfigureTally = hasPermission(effectiveRole, Permission.MANAGE_TALLY_CONFIG);

  // Close floating menu on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  // Close open modals on Escape key
  useEffect(() => {
    if (!scriptureModalOpen && !unavailableNotice) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setScriptureModalOpen(false);
        setUnavailableNotice(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scriptureModalOpen, unavailableNotice]);

  const handleUnavailableForm = (formKey: TallyFormKey) => {
    const record = forms[formKey];
    setMenuOpen(false);
    setUnavailableNotice({
      formKey,
      reason: record.configured && !record.isActive ? 'inactive' : 'unconfigured',
    });
  };

  const handleOpenScripture = () => {
    setMenuOpen(false);

    setScriptureModalOpen(true);
  };

  const hasActiveScripture = scripture.configured && scripture.isActive;

  return (
    <>
      <style>{`
        @keyframes hiveBuzz {
          0%, 82%, 100% { box-shadow: 0 0 0 0 rgba(212,175,55,0.35); }
          88% { box-shadow: 0 0 0 12px rgba(212,175,55,0.12); }
          94% { box-shadow: 0 0 0 5px rgba(212,175,55,0.18); }
        }
        @keyframes hiveShake {
          0%, 84%, 100% { transform: rotate(0deg); }
          86% { transform: rotate(-12deg); }
          88% { transform: rotate(12deg); }
          90% { transform: rotate(-9deg); }
          92% { transform: rotate(7deg); }
          94% { transform: rotate(0deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .hive-motion { animation: none !important; }
        }
      `}</style>

      {/* Fixed Bottom-Right HIVE BUZZ Floating Action Button & Menu */}
      <div
        ref={containerRef}
        className="fixed right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] sm:right-[max(1.5rem,env(safe-area-inset-right))] sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-40"
      >
        {/* Expandable Compact Floating Menu Above FAB */}
        {menuOpen && (
          <div
            role="menu"
            aria-label="HIVE BUZZ actions"
            className="absolute bottom-full right-0 mb-3 w-[min(calc(100vw-2rem),20rem)] max-h-[calc(100vh-7rem)] overflow-y-auto overflow-x-hidden origin-bottom-right bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl shadow-black/15 dark:shadow-black/60"
          >
            {/* Compact Brand Header */}
            <div className="px-4 py-2.5 bg-[#0A0A0A] dark:bg-[#09090B] border-b border-neutral-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-1.5 h-3.5 bg-[#D4AF37] rounded-xs shrink-0" aria-hidden="true" />
                <span className="font-display text-xs font-bold tracking-[0.08em] text-white truncate">
                  HIVE BUZZ
                </span>
              </div>
              <Scissors className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />
            </div>

            {/* Exactly Three Options: A. RECORD INCOME, B. RECORD EXPENSE, C. TODAY'S SCRIPTURE */}
            <div className="p-1.5 space-y-1">
              {incomeReady ? (
                <a
                  role="menuitem"
                  href={forms.income.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold tracking-[0.02em] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Banknote
                      className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">RECORD INCOME</span>
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleUnavailableForm('income')}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold tracking-[0.02em] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Banknote
                      className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">RECORD INCOME</span>
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              )}

              {expenseReady ? (
                <a
                  role="menuitem"
                  href={forms.expense.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpen(false)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold tracking-[0.02em] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Receipt
                      className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">RECORD EXPENSE</span>
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0"
                    aria-hidden="true"
                  />
                </a>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleUnavailableForm('expense')}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold tracking-[0.02em] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Receipt
                      className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">RECORD EXPENSE</span>
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              )}

              <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />

              <button
                type="button"
                role="menuitem"
                onClick={handleOpenScripture}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs font-semibold tracking-[0.02em] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-[#FBF8EE] dark:hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BookOpen
                    className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">TODAY&apos;S SCRIPTURE</span>
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Circular Gold Floating Button with Black Salon Scissors Icon */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="HIVE BUZZ quick actions"
          title="HIVE BUZZ"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className={`w-[76px] h-[76px] rounded-full animate-[hiveBuzz_3.5s_ease-in-out_infinite] hive-motion bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] text-[#0A0A0A] shadow-lg shadow-black/20 dark:shadow-black/60 border border-[#0A0A0A]/15 dark:border-[#FAFAFA]/20 inline-flex items-center justify-center transition-all duration-200 ease-out hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] ${
            menuOpen ? 'ring-2 ring-[#0A0A0A]/25 dark:ring-white/30' : ''
          }`}
        >
          <Scissors
            className={`w-8 h-8 text-[#0A0A0A] animate-[hiveShake_2.8s_ease-in-out_infinite] hive-motion transition-transform duration-200 ease-out ${
              menuOpen ? '-rotate-12' : 'rotate-0'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Today's Scripture Modal */}
      {scriptureModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hive-buzz-scripture-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setScriptureModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl">
            {/* Official Black & Gold Modal Header */}
            <div className="px-6 py-4 bg-[#0A0A0A] dark:bg-[#09090B] border-b border-neutral-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <BookOpen className="w-4 h-4 text-[#D4AF37] shrink-0" aria-hidden="true" />
                <span
                  id="hive-buzz-scripture-heading"
                  className="font-display text-xs font-bold tracking-[0.08em] text-white truncate"
                >
                  TODAY&apos;S SCRIPTURE
                </span>
              </div>
              <button
                type="button"
                onClick={() => setScriptureModalOpen(false)}
                aria-label="Close scripture card"
                className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scripture Body */}
            <div className="p-6 sm:p-8">
              {isScriptureLoading ? (
                <div className="space-y-3">
                  <div className="h-5 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
                  <div className="h-4 w-full bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
                  <div className="h-4 w-5/6 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
                  <div className="h-4 w-32 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse pt-2" />
                </div>
              ) : hasActiveScripture ? (
                <div className="space-y-5">
                  <div>
                    <div className="h-[2px] w-10 bg-[#C9A227] dark:bg-[#D4AF37]" />
                    <h2 className="mt-3 text-xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] leading-snug">
                      {scripture.title}
                    </h2>
                  </div>

                  <blockquote className="text-base sm:text-[17px] text-neutral-800 dark:text-neutral-100 leading-relaxed whitespace-pre-line">
                    &ldquo;{scripture.verse}&rdquo;
                  </blockquote>

                  <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#8A690E] dark:text-[#E5C158]">
                      {scripture.reference}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      HIVE BUZZ
                    </span>
                  </div>
                </div>
              ) : (
                <div className="py-4 text-center space-y-2.5">
                  <div className="mx-auto w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-[#8A690E] dark:text-[#D4AF37]">
                    <BookOpen className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                    No daily scripture is currently available.
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto leading-relaxed">
                    An administrator can configure and activate today&apos;s scripture under
                    Management → Daily Scripture.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-neutral-50 dark:bg-[#1B1B1F] border-t border-neutral-100 dark:border-neutral-800 flex justify-end">
              <button
                type="button"
                onClick={() => setScriptureModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0A0A0A] hover:bg-neutral-800 dark:bg-[#D4AF37] dark:text-[#0A0A0A] dark:hover:bg-[#E5C158] rounded-md transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tally Form Unavailable Notice Modal */}
      {unavailableNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hive-buzz-tally-notice-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setUnavailableNotice(null);
            }
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-md bg-[#FBF8EE] dark:bg-[#D4AF37]/15 text-[#8A690E] dark:text-[#E5C158] shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2
                    id="hive-buzz-tally-notice-heading"
                    className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]"
                  >
                    {unavailableNotice.reason === 'inactive'
                      ? unavailableNotice.formKey === 'income'
                        ? 'The Record Income form is currently inactive.'
                        : 'The Record Expense form is currently inactive.'
                      : unavailableNotice.formKey === 'income'
                        ? 'The Record Income form has not yet been configured.'
                        : 'The Record Expense form has not yet been configured.'}
                  </h2>
                  <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {unavailableNotice.reason === 'inactive'
                      ? 'An administrator can reactivate this form under Management → Tally Forms.'
                      : 'Please ask an administrator to configure this form link under Management → Tally Forms.'}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                {canConfigureTally && onNavigateToTallySettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setUnavailableNotice(null);
                      onNavigateToTallySettings();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] rounded-md transition-colors cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Open Tally Forms</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUnavailableNotice(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

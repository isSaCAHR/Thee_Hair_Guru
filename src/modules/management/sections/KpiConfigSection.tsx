import React, { useEffect, useState } from 'react';
import { Check, Save } from 'lucide-react';
import {
  saveKpiVisibilityConfig,
  subscribeToKpiConfig,
  type KpiVisibilityConfig,
} from '../../kpi-engine/kpiConfigService';
import {
  ALL_OPERATIONAL_KPI_IDS,
  OPERATIONAL_KPI_REGISTRY,
} from '../../kpi-engine/operationalKpiRegistry';
import type { OperationalKpiId } from '../../kpi-engine/types';

export function KpiConfigSection() {
  const [config, setConfig] = useState<KpiVisibilityConfig>({
    enabledKpiIds: [...ALL_OPERATIONAL_KPI_IDS],
    updatedAt: null,
    updatedByUid: null,
  });
  const [selectedIds, setSelectedIds] = useState<OperationalKpiId[]>([
    ...ALL_OPERATIONAL_KPI_IDS,
  ]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    const unsubscribe = subscribeToKpiConfig(
      (next) => {
        setConfig(next);
        setSelectedIds(next.enabledKpiIds);
        setIsLoading(false);
      },
      (err) => {
        setFeedback({ type: 'error', message: err });
        setIsLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const toggleKpi = (id: OperationalKpiId) => {
    setFeedback(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSaving(true);
    try {
      await saveKpiVisibilityConfig(selectedIds);
      setFeedback({
        type: 'success',
        message: 'Operational KPI visibility saved to central Firestore configuration.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to save KPI settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden"
    >
      <div className="p-6 border-b border-neutral-200 dark:border-neutral-800">
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
          Section G · Operational Metric Visibility
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          KPI Configuration
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
          Control which operational KPI cards appear on the Home Dashboard. Spreadsheet formula bindings will be configured once Google Sheets columns are finalized.
        </p>
      </div>

      {isLoading ? (
        <div className="p-6 space-y-3">
          <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
          {OPERATIONAL_KPI_REGISTRY.map((kpi) => {
            const checked = selectedIds.includes(kpi.id);
            return (
              <label
                key={kpi.id}
                className="px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-[#FBF8EE]/60 dark:hover:bg-[#D4AF37]/10 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                    {kpi.label}
                  </div>
                  <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                    {kpi.category} · {kpi.description}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleKpi(kpi.id)}
                  className="mt-1 w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 accent-[#C9A227] dark:accent-[#D4AF37] text-[#C9A227] focus:ring-[#C9A227] shrink-0"
                />
              </label>
            );
          })}
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`px-6 py-3 border-t border-neutral-100 dark:border-neutral-800 text-sm flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'text-[#0A0A0A] dark:text-[#FAFAFA] bg-[#FBF8EE] dark:bg-[#D4AF37]/10'
              : 'text-rose-700 dark:text-rose-400 bg-rose-50/40 dark:bg-rose-950/50'
          }`}
        >
          {feedback.type === 'success' && (
            <Check className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          <span className="font-mono tabular-nums font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
            {selectedIds.length}/{OPERATIONAL_KPI_REGISTRY.length}
          </span>{' '}
          operational KPIs enabled
          {config.updatedAt ? ` · Saved ${config.updatedAt.toDate().toLocaleString()}` : ''}
        </span>
        <button
          type="submit"
          disabled={isSaving || isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving…' : 'Save KPI Settings'}
        </button>
      </div>
    </form>
  );
}

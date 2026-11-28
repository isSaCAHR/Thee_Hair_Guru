import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  CircleOff,
  ExternalLink,
  Eye,
  Receipt,
  Save,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useTallyConfig } from '../../tally-config/TallyConfigContext';
import type { TallyFormKey, TallyFormRecord } from '../../tally-config/types';
import { TALLY_URL_MAX_LENGTH, validateTallyFormUrl } from '../../tally-config/validation';

interface TallyFormCardProps {
  cardNumber: '1' | '2';
  cardHeading: string;
  fieldLabel: string;
  placeholder: string;
  record: TallyFormRecord;
  isLoading: boolean;
  canEdit: boolean;
  currentUserUid?: string;
  onSaveUrl: (formKey: TallyFormKey, url: string, isActive: boolean) => Promise<string>;
  onToggleActive: (formKey: TallyFormKey, nextActive: boolean) => Promise<void>;
}

function TallyFormCard({
  cardNumber,
  cardHeading,
  fieldLabel,
  placeholder,
  record,
  isLoading,
  canEdit,
  currentUserUid,
  onSaveUrl,
  onToggleActive,
}: TallyFormCardProps) {
  const [urlInput, setUrlInput] = useState(record.url);
  const [touched, setTouched] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setUrlInput(record.url);
  }, [record.url]);

  const validation = validateTallyFormUrl(urlInput, fieldLabel);
  const hasUnsavedChanges = canEdit && urlInput.trim() !== record.url;
  const isActive = record.configured && record.isActive;
  const testableUrl = canEdit
    ? validation.valid
      ? validation.normalized
      : record.configured
        ? record.url
        : ''
    : record.configured
      ? record.url
      : '';

  const Icon = record.formKey === 'income' ? Banknote : Receipt;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canEdit) return;

    setTouched(true);
    setFeedback(null);

    if (!validation.valid) {
      setFeedback({
        type: 'error',
        message: validation.error ?? `${fieldLabel} is invalid.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      const nextActive = record.configured ? record.isActive : true;
      const savedUrl = await onSaveUrl(record.formKey, validation.normalized, nextActive);
      setUrlInput(savedUrl);
      setTouched(false);
      setFeedback({
        type: 'success',
        message: `${record.formName} URL saved to the central database and synced across authorised devices.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : `Unable to save ${record.formName} configuration.`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusToggle = async () => {
    if (!canEdit) return;

    if (!record.configured) {
      setFeedback({
        type: 'error',
        message: `Save a valid HTTPS ${fieldLabel} before activating this form.`,
      });
      return;
    }

    setFeedback(null);
    setIsToggling(true);
    try {
      const nextActive = !record.isActive;
      await onToggleActive(record.formKey, nextActive);
      setFeedback({
        type: 'success',
        message: nextActive
          ? `${record.formName} is now Active on the Home Dashboard.`
          : `${record.formName} is now Inactive on the Home Dashboard and cannot be opened by staff.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : `Unable to update ${record.formName} status.`,
      });
    } finally {
      setIsToggling(false);
    }
  };

  const handleInvalidTestClick = () => {
    setTouched(true);
    setFeedback({
      type: 'error',
      message: canEdit
        ? validation.error ?? `Enter a valid HTTPS ${fieldLabel} before testing the link.`
        : `No ${fieldLabel} has been configured by an Administrator yet.`,
    });
  };

  const updatedByLabel = record.updatedBy
    ? record.updatedBy === currentUserUid
      ? 'You'
      : `Admin (${record.updatedBy.slice(0, 6)}…)`
    : null;

  return (
    <form
      onSubmit={handleSave}
      noValidate
      className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 flex flex-col justify-between space-y-5"
    >
      <div className="space-y-5">
        {/* Card Header & Active/Inactive Status */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`p-2.5 rounded-md shrink-0 ${
                record.formKey === 'income'
                  ? 'bg-[#FBF8EE] dark:bg-[#D4AF37]/15 border border-[#C9A227]/45 dark:border-[#D4AF37]/30 text-[#8A690E] dark:text-[#E5C158]'
                  : 'bg-[#0A0A0A] dark:bg-[#1E1E22] dark:border dark:border-[#D4AF37]/35 text-[#D4AF37]'
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Card {cardNumber} · {cardHeading}
              </p>
              <h3 className="mt-0.5 text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {record.formName}
              </h3>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isActive
                  ? 'text-[#8A690E] dark:text-[#E5C158]'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {isActive ? (
                <CheckCircle2
                  className="w-3.5 h-3.5 text-[#C9A227] dark:text-[#D4AF37]"
                  aria-hidden="true"
                />
              ) : (
                <CircleOff
                  className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500"
                  aria-hidden="true"
                />
              )}
              <span>{isActive ? 'Active' : 'Inactive'}</span>
            </span>

            {canEdit && record.configured && (
              <button
                type="button"
                disabled={isToggling || isSaving}
                onClick={() => void handleStatusToggle()}
                className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] underline underline-offset-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isToggling
                  ? 'Updating…'
                  : isActive
                    ? 'Set Inactive'
                    : 'Set Active'}
              </button>
            )}
          </div>
        </div>

        {/* URL Input Field */}
        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <label
            htmlFor={`tally-url-${record.formKey}`}
            className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
          >
            {fieldLabel}
          </label>
          <input
            id={`tally-url-${record.formKey}`}
            type="url"
            inputMode="url"
            required
            readOnly={!canEdit}
            maxLength={TALLY_URL_MAX_LENGTH}
            placeholder={canEdit ? placeholder : 'Not yet configured by Administrator'}
            value={urlInput}
            disabled={isLoading || isSaving}
            onBlur={() => {
              if (canEdit) setTouched(true);
            }}
            onChange={(e) => {
              if (!canEdit) return;
              setUrlInput(e.target.value);
              setFeedback(null);
            }}
            aria-invalid={canEdit && touched && !validation.valid ? 'true' : undefined}
            className={`mt-1.5 w-full px-3.5 py-2.5 font-mono text-sm border rounded-md focus:outline-none transition-colors placeholder:text-neutral-400 dark:placeholder:text-neutral-500 ${
              !canEdit
                ? 'bg-neutral-50 dark:bg-[#1B1B1F] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 cursor-default'
                : touched && !validation.valid
                  ? 'bg-white dark:bg-[#1B1B1F] text-[#0A0A0A] dark:text-[#FAFAFA] border-rose-400 dark:border-rose-500 focus:border-rose-600 dark:focus:border-rose-400'
                  : 'bg-white dark:bg-[#1B1B1F] text-[#0A0A0A] dark:text-[#FAFAFA] border-neutral-300 dark:border-neutral-700 focus:border-[#C9A227] dark:focus:border-[#D4AF37] disabled:bg-neutral-50 dark:disabled:bg-[#141416]'
            }`}
          />
          {canEdit && touched && !validation.valid ? (
            <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-400" role="alert">
              {validation.error}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
              {canEdit
                ? 'Requires a valid HTTPS Tally link. Empty, malformed, or non-HTTPS URLs are rejected.'
                : 'Read-only view · Only Administrators can modify Tally form URLs.'}
            </p>
          )}
        </div>

        {/* Save & Test Link Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          {canEdit && (
            <button
              type="submit"
              disabled={isLoading || isSaving}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] active:scale-[0.98] disabled:opacity-50 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>{isSaving ? 'Saving…' : 'Save'}</span>
            </button>
          )}

          {testableUrl ? (
            <a
              href={testableUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0"
            >
              <span>Test Link</span>
              <ExternalLink className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 shrink-0" />
            </a>
          ) : (
            <button
              type="button"
              disabled={isLoading}
              onClick={handleInvalidTestClick}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-[#1B1B1F] border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Test Link</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>
          )}
        </div>

        {/* Inline Validation / Save Feedback */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`text-xs leading-relaxed flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'text-[#8A690E] dark:text-[#E5C158]'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      {/* Persistence Footer */}
      <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2">
        {hasUnsavedChanges ? (
          <span className="font-medium text-[#8A690E] dark:text-[#E5C158]">
            Unsaved URL changes
          </span>
        ) : record.updatedAt ? (
          <span>
            Saved {record.updatedAt.toDate().toLocaleString()}
            {updatedByLabel ? ` · ${updatedByLabel}` : ''}
          </span>
        ) : (
          <span>Not yet saved in central database</span>
        )}
        <span className="font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
          tallyForms/config
        </span>
      </div>
    </form>
  );
}

interface TallyFormsSectionProps {
  canEdit: boolean;
}

export function TallyFormsSection({ canEdit }: TallyFormsSectionProps) {
  const { user } = useAuth();
  const { forms, isLoading, error, saveFormUrl, toggleFormActive } = useTallyConfig();

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6">
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
          Section B · External Data-Entry Configuration
          {!canEdit ? ' · Read-Only Executive Access' : ''}
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          Tally Forms
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-3xl">
          External Tally form links used by staff to submit income and expense records into THEE HAIR GURU Master Google Spreadsheet. Stored centrally in Firestore and synced across authorised devices.
        </p>

        {!canEdit && (
          <div className="mt-4 pt-3.5 border-t border-neutral-100 dark:border-neutral-800 flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300">
            <Eye className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] mt-0.5 shrink-0" />
            <span>
              You are viewing this section in read-only mode as an Executive. Only Administrators can edit Tally form URLs or change Active/Inactive status.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-start gap-2 text-sm text-rose-700 dark:text-rose-400"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Two Separate Configuration Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <TallyFormCard
          cardNumber="1"
          cardHeading="Income Form"
          fieldLabel="Income Tally Form URL"
          placeholder="https://tally.so/r/your-income-form"
          record={forms.income}
          isLoading={isLoading}
          canEdit={canEdit}
          currentUserUid={user?.uid}
          onSaveUrl={saveFormUrl}
          onToggleActive={toggleFormActive}
        />

        <TallyFormCard
          cardNumber="2"
          cardHeading="Expense Form"
          fieldLabel="Expense Tally Form URL"
          placeholder="https://tally.so/r/your-expense-form"
          record={forms.expense}
          isLoading={isLoading}
          canEdit={canEdit}
          currentUserUid={user?.uid}
          onSaveUrl={saveFormUrl}
          onToggleActive={toggleFormActive}
        />
      </div>
    </div>
  );
}

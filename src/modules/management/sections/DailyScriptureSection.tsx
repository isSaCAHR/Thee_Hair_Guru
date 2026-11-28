import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  CircleOff,
  Save,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useDailyScripture } from '../../daily-scripture/DailyScriptureContext';
import {
  SCRIPTURE_REFERENCE_MAX_LENGTH,
  SCRIPTURE_TITLE_MAX_LENGTH,
  SCRIPTURE_VERSE_MAX_LENGTH,
  validateDailyScriptureInput,
} from '../../daily-scripture/validation';

export function DailyScriptureSection() {
  const { user } = useAuth();
  const { scripture, isLoading, error, saveScripture, setScriptureActive } = useDailyScripture();

  const [titleInput, setTitleInput] = useState(scripture.title);
  const [verseInput, setVerseInput] = useState(scripture.verse);
  const [referenceInput, setReferenceInput] = useState(scripture.reference);
  const [activeInput, setActiveInput] = useState(scripture.isActive);
  const [touched, setTouched] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setTitleInput(scripture.title);
    setVerseInput(scripture.verse);
    setReferenceInput(scripture.reference);
    setActiveInput(scripture.configured ? scripture.isActive : true);
  }, [scripture.configured, scripture.title, scripture.verse, scripture.reference, scripture.isActive]);

  const validation = validateDailyScriptureInput({
    title: titleInput,
    verse: verseInput,
    reference: referenceInput,
  });

  const hasUnsavedChanges =
    titleInput.trim() !== scripture.title ||
    verseInput.trim() !== scripture.verse ||
    referenceInput.trim() !== scripture.reference ||
    (scripture.configured && activeInput !== scripture.isActive);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    setFeedback(null);

    if (!validation.valid) {
      setFeedback({
        type: 'error',
        message: validation.error ?? 'Please complete all scripture fields before saving.',
      });
      return;
    }

    setIsSaving(true);
    try {
      await saveScripture({
        title: validation.normalized.title,
        verse: validation.normalized.verse,
        reference: validation.normalized.reference,
        isActive: activeInput,
      });
      setTouched(false);
      setFeedback({
        type: 'success',
        message: activeInput
          ? 'Daily scripture saved and activated for all dashboard users in Hive Buzz.'
          : 'Daily scripture saved as inactive and hidden from Hive Buzz.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save daily scripture.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickStatusToggle = async () => {
    if (!scripture.configured) return;

    setFeedback(null);
    setIsToggling(true);
    try {
      const nextActive = !scripture.isActive;
      await setScriptureActive(nextActive);
      setActiveInput(nextActive);
      setFeedback({
        type: 'success',
        message: nextActive
          ? "Daily scripture is now Active and visible in Hive Buzz's Today's Scripture."
          : 'Daily scripture has been deactivated and hidden from Hive Buzz.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update scripture status.',
      });
    } finally {
      setIsToggling(false);
    }
  };

  const updatedByLabel = scripture.updatedByUid
    ? scripture.updatedByUid === user?.uid
      ? 'You'
      : `Admin (${scripture.updatedByUid.slice(0, 6)}…)`
    : null;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Section I · Hive Buzz Spiritual Inspiration
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              DAILY SCRIPTURE
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-3xl">
              Configure the daily scripture displayed when dashboard users select Today&apos;s
              Scripture inside Hive Buzz. Stored centrally in Firestore; only Administrators may
              create or edit it.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                scripture.configured && scripture.isActive
                  ? 'text-[#8A690E] dark:text-[#E5C158]'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {scripture.configured && scripture.isActive ? (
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
              <span>
                {!scripture.configured
                  ? 'Not Configured'
                  : scripture.isActive
                    ? 'Active'
                    : 'Inactive'}
              </span>
            </span>

            {scripture.configured && (
              <button
                type="button"
                disabled={isToggling || isSaving || isLoading}
                onClick={() => void handleQuickStatusToggle()}
                className="text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA] underline underline-offset-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isToggling
                  ? 'Updating…'
                  : scripture.isActive
                    ? 'Deactivate Scripture'
                    : 'Activate Scripture'}
              </button>
            )}
          </div>
        </div>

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

      <form
        onSubmit={handleSave}
        noValidate
        className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-neutral-100 dark:border-neutral-800">
          <div className="p-2.5 rounded-md bg-[#FBF8EE] dark:bg-[#D4AF37]/15 border border-[#C9A227]/45 dark:border-[#D4AF37]/30 text-[#8A690E] dark:text-[#E5C158] shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {scripture.configured ? 'Edit or Replace Scripture' : 'Configure Daily Scripture'}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              All fields are required when saving a daily scripture entry.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="scripture-title"
              className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              Scripture Title / Theme
            </label>
            <input
              id="scripture-title"
              type="text"
              required
              maxLength={SCRIPTURE_TITLE_MAX_LENGTH}
              value={titleInput}
              disabled={isLoading || isSaving}
              onBlur={() => setTouched(true)}
              onChange={(e) => {
                setTitleInput(e.target.value);
                setFeedback(null);
              }}
              placeholder="Enter scripture title or daily theme"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="scripture-reference"
              className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              Scripture Reference
            </label>
            <input
              id="scripture-reference"
              type="text"
              required
              maxLength={SCRIPTURE_REFERENCE_MAX_LENGTH}
              value={referenceInput}
              disabled={isLoading || isSaving}
              onBlur={() => setTouched(true)}
              onChange={(e) => {
                setReferenceInput(e.target.value);
                setFeedback(null);
              }}
              placeholder="Book Chapter:Verse"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 disabled:opacity-60"
            />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="scripture-verse"
                className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
              >
                Bible Verse
              </label>
              <span className="font-mono tabular-nums text-[11px] text-neutral-500 dark:text-neutral-400">
                {verseInput.length}/{SCRIPTURE_VERSE_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="scripture-verse"
              required
              rows={4}
              maxLength={SCRIPTURE_VERSE_MAX_LENGTH}
              value={verseInput}
              disabled={isLoading || isSaving}
              onBlur={() => setTouched(true)}
              onChange={(e) => {
                setVerseInput(e.target.value);
                setFeedback(null);
              }}
              placeholder="Enter the full Bible verse text"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm leading-relaxed text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37] placeholder:text-neutral-400 dark:placeholder:text-neutral-500 disabled:opacity-60"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-neutral-800 dark:text-neutral-200 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={activeInput}
            disabled={isLoading || isSaving}
            onChange={(e) => {
              setActiveInput(e.target.checked);
              setFeedback(null);
            }}
            className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 accent-[#C9A227] dark:accent-[#D4AF37]"
          />
          <span>Active — show this scripture in Hive Buzz (&quot;Today&apos;s Scripture&quot;)</span>
        </label>

        {touched && !validation.valid && (
          <p className="text-xs text-rose-700 dark:text-rose-400" role="alert">
            {validation.error}
          </p>
        )}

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

        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-2">
            {hasUnsavedChanges ? (
              <span className="font-medium text-[#8A690E] dark:text-[#E5C158]">
                Unsaved scripture changes
              </span>
            ) : scripture.updatedAt ? (
              <span>
                Saved {scripture.updatedAt.toDate().toLocaleString()}
                {updatedByLabel ? ` · ${updatedByLabel}` : ''}
              </span>
            ) : (
              <span>No scripture saved in Firestore yet</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
              daily_scripture/active
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || isSaving}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] active:scale-[0.98] disabled:opacity-50 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? 'Saving…' : 'Save Daily Scripture'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

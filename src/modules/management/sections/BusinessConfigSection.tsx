import React, { useEffect, useState } from 'react';
import { Check, Save } from 'lucide-react';
import {
  ALLOWED_DIVISIONS,
  saveBusinessConfig,
  type BusinessConfig,
  type BusinessDivision,
} from '../businessConfigService';

interface BusinessConfigSectionProps {
  config: BusinessConfig;
}

export function BusinessConfigSection({ config }: BusinessConfigSectionProps) {
  const [businessName, setBusinessName] = useState(config.businessName);
  const [country, setCountry] = useState(config.country);
  const [city, setCity] = useState(config.city);
  const [currency, setCurrency] = useState(config.currency);
  const [timezone, setTimezone] = useState(config.timezone);
  const [divisions, setDivisions] = useState<BusinessDivision[]>(config.divisions);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setBusinessName(config.businessName);
    setCountry(config.country);
    setCity(config.city);
    setCurrency(config.currency);
    setTimezone(config.timezone);
    setDivisions(config.divisions);
  }, [config]);

  const toggleDivision = (division: BusinessDivision) => {
    setDivisions((prev) =>
      prev.includes(division) ? prev.filter((item) => item !== division) : [...prev, division]
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setIsSaving(true);

    try {
      await saveBusinessConfig({
        businessName,
        country,
        city,
        currency,
        timezone,
        divisions,
      });
      setFeedback({
        type: 'success',
        message: 'Business configuration saved to the central backend store.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to save business configuration.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-6"
    >
      <div>
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
          Section A · Central Organisation Profile
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          Business Configuration
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          Maintain THEE HAIR GURU organisational profile and operating parameters for Rwanda.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
        <div>
          <label
            htmlFor="biz-name"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-200"
          >
            Business Name
          </label>
          <input
            id="biz-name"
            type="text"
            required
            maxLength={120}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>

        <div>
          <label
            htmlFor="biz-country"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-200"
          >
            Country of Operation
          </label>
          <input
            id="biz-country"
            type="text"
            required
            maxLength={80}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>

        <div>
          <label
            htmlFor="biz-city"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-200"
          >
            Primary City / Branch
          </label>
          <input
            id="biz-city"
            type="text"
            maxLength={80}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>

        <div>
          <label
            htmlFor="biz-currency"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-200"
          >
            Operating Currency (ISO Code)
          </label>
          <input
            id="biz-currency"
            type="text"
            required
            maxLength={10}
            value={currency}
            onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            className="mt-1.5 w-full px-3 py-2 font-mono text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="biz-tz"
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-200"
          >
            Operating Timezone
          </label>
          <input
            id="biz-tz"
            type="text"
            required
            maxLength={64}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="mt-1.5 w-full sm:max-w-sm px-3 py-2 font-mono text-sm text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
          />
        </div>
      </div>

      <fieldset className="pt-4 border-t border-neutral-100 dark:border-neutral-800">
        <legend className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
          Active Business Divisions
        </legend>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALLOWED_DIVISIONS.map((division) => {
            const checked = divisions.includes(division);
            return (
              <label
                key={division}
                className="flex items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDivision(division)}
                  className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-700 accent-[#C9A227] dark:accent-[#D4AF37] text-[#C9A227] focus:ring-[#C9A227]"
                />
                <span>{division}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`text-sm flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'text-[#8A690E] dark:text-[#E5C158]'
              : 'text-rose-700 dark:text-rose-400'
          }`}
        >
          {feedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
          <span>{feedback.message}</span>
        </p>
      )}

      <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-4">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          {config.updatedAt
            ? `Last saved ${config.updatedAt.toDate().toLocaleString()}`
            : 'Using default Rwanda profile until saved'}
        </span>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0A0A0A] bg-[#C9A227] hover:bg-[#B8921D] dark:bg-[#D4AF37] dark:hover:bg-[#E5C158] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving…' : 'Save Business Profile'}
        </button>
      </div>
    </form>
  );
}

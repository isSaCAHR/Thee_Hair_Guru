import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, Clock3 } from 'lucide-react';
import { useBiData } from './BiDataContext';
import { formatShortDate, GLOBAL_DATE_PRESETS } from './dateFilterUtils';
import type { GlobalDatePreset } from './types';

interface GlobalDateFilterBarProps {
  compact?: boolean;
}

export function GlobalDateFilterBar({ compact = false }: GlobalDateFilterBarProps) {
  const { dateRange, setDatePreset, setCustomDateRange } = useBiData();
  const [rwandaNow, setRwandaNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setRwandaNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const rwandaDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kigali',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(rwandaNow);

  const rwandaTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kigali',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(rwandaNow);
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const activePresetLabel =
    GLOBAL_DATE_PRESETS.find((p) => p.id === dateRange.preset)?.label ?? dateRange.label;

  return (
    <div className={`bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg ${compact ? "px-3 py-2" : "px-4 py-2.5"} flex flex-col gap-2`}>
      <div className="flex flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* Compact Reporting Period Dropdown + Active Date Span */}
        <div className="flex flex-row flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-xs">
            <Calendar className="w-4 h-4 text-[#8A690E] dark:text-[#D4AF37] shrink-0" />
            <span className="font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
              Reporting Period:
            </span>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                aria-label="Select reporting period"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] bg-[#FAFAFA] dark:bg-[#1B1B1F] hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{activePresetLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37] transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="listbox"
                  aria-label="Reporting period options"
                  className="absolute left-0 mt-1.5 w-48 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg py-1 z-30"
                >
                  {GLOBAL_DATE_PRESETS.map((preset) => {
                    const active = dateRange.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setDatePreset(preset.id as GlobalDatePreset);
                          setMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0A0A0A] text-white dark:bg-[#D4AF37] dark:text-[#0A0A0A] font-semibold'
                            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <span>{preset.label}</span>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-[#D4AF37] dark:text-[#0A0A0A] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
            {formatShortDate(dateRange.startDate)} – {formatShortDate(dateRange.endDate)}
          </span>
        </div>

        {/* Live Rwanda Date and Time */}
        <div
          className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0"
          title="Current local time in Kigali, Rwanda"
        >
          <Clock3 className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37]" />
          <span>{rwandaDate}</span>
          <span className="text-neutral-300 dark:text-neutral-700">·</span>
          <span className="font-mono tabular-nums font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            {rwandaTime}
          </span>
        </div>
      </div>

      {/* Custom Date Range Inputs */}
      {dateRange.preset === 'custom' && (
        <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300">
            <span>From</span>
            <input
              type="date"
              value={dateRange.startDate}
              max={dateRange.endDate}
              onChange={(e) => {
                if (e.target.value) {
                  setCustomDateRange(e.target.value, dateRange.endDate);
                }
              }}
              className="font-mono text-xs text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
            />
          </label>
          <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300">
            <span>To</span>
            <input
              type="date"
              value={dateRange.endDate}
              min={dateRange.startDate}
              onChange={(e) => {
                if (e.target.value) {
                  setCustomDateRange(dateRange.startDate, e.target.value);
                }
              }}
              className="font-mono text-xs text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37]"
            />
          </label>
        </div>
      )}
    </div>
  );
}

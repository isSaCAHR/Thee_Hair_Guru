import React from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { UserProfileMenu } from '../auth/UserProfileMenu';
import type { PrimaryAreaId } from '../permissions/permissions';
import { useTheme } from '../theme/ThemeContext';
import { getNavigationItemById } from './navigationConfig';
import { SyncStatusBell } from './SyncStatusBell';

interface TopHeaderProps {
  activeArea: PrimaryAreaId;
  secondaryLabel?: string;
  businessName: string;
  onOpenMobileMenu: () => void;
}

export function TopHeader({
  activeArea,
  secondaryLabel,
  businessName,
  onOpenMobileMenu,
}: TopHeaderProps) {
  const areaItem = getNavigationItemById(activeArea);
  const { isDark, toggleTheme } = useTheme();
  const tooltipLabel = isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme';

  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white dark:bg-[#111114] border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 transition-colors duration-200 ease-out">
      {/* Left: Mobile Trigger & Contextual Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-1.5 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="font-display font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap shrink-0 lg:hidden">
            {businessName}
          </span>
          <span className="text-[#C9A227] dark:text-[#D4AF37] lg:hidden" aria-hidden="true">
            /
          </span>
          <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA] truncate whitespace-nowrap">
            {areaItem.label}
          </span>
          {secondaryLabel && (
            <>
              <span className="text-[#C9A227] dark:text-[#D4AF37] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-neutral-500 dark:text-neutral-400 hidden sm:inline truncate whitespace-nowrap">
                {secondaryLabel}
              </span>
            </>
          )}
        </nav>
      </div>

      {/* Right: Compact Icon-Only Theme Toggle, Synchronization Indicator & User Profile Menu */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={tooltipLabel}
          title={tooltipLabel}
          className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/60 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
        >
          <span className="relative w-4 h-4 flex items-center justify-center" aria-hidden="true">
            <Sun
              className={`w-4 h-4 text-[#C9A227] absolute inset-0 transition-all duration-200 ease-out ${
                isDark ? 'opacity-0 -rotate-90 scale-75' : 'opacity-100 rotate-0 scale-100'
              }`}
            />
            <Moon
              className={`w-4 h-4 text-[#D4AF37] absolute inset-0 transition-all duration-200 ease-out ${
                isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 rotate-90 scale-75'
              }`}
            />
          </span>
        </button>

        <SyncStatusBell />
        <UserProfileMenu />
      </div>
    </header>
  );
}

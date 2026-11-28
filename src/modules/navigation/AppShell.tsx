import React, { useState } from 'react';
import { HiveBuzzWidget } from '../hive-buzz/HiveBuzzWidget';
import type { PrimaryAreaId } from '../permissions/permissions';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';

interface AppShellProps {
  activeArea: PrimaryAreaId;
  secondaryLabel?: string;
  businessName: string;
  onSelectArea: (area: PrimaryAreaId) => void;
  onNavigateToTallySettings?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeArea,
  secondaryLabel,
  businessName,
  onSelectArea,
  onNavigateToTallySettings,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#FAFAFA] dark:bg-[#09090B] text-[#0A0A0A] dark:text-[#FAFAFA] transition-colors duration-200 ease-out">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        <Sidebar
          activeArea={activeArea}
          onSelectArea={onSelectArea}
          businessName={businessName}
        />
      </aside>

      {/* Mobile Collapsible Navigation Drawer */}
      <MobileDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        activeArea={activeArea}
        onSelectArea={onSelectArea}
        businessName={businessName}
      />

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeader
          activeArea={activeArea}
          secondaryLabel={secondaryLabel}
          businessName={businessName}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-7 pb-24">
          {children}
        </main>
      </div>

      {/* HIVE BUZZ Quick Actions Floating Button */}
      <HiveBuzzWidget onNavigateToTallySettings={onNavigateToTallySettings} />
    </div>
  );
}

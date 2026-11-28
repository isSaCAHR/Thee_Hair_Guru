import React, { useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { AccessBoundary } from '../permissions/AccessBoundary';
import { hasPermission, Permission } from '../permissions/permissions';
import type { BusinessConfig } from './businessConfigService';
import { MANAGEMENT_SECTIONS, type ManagementSectionId } from './managementSections';
import { AccessControlSection } from './sections/AccessControlSection';
import { BusinessConfigSection } from './sections/BusinessConfigSection';
import { DailyScriptureSection } from './sections/DailyScriptureSection';
import { DataSourcesSection } from './sections/DataSourcesSection';
import { KpiConfigSection } from './sections/KpiConfigSection';
import { SynchronisationSection } from './sections/SynchronisationSection';
import { SystemSettingsSection } from './sections/SystemSettingsSection';
import { TallyFormsSection } from './sections/TallyFormsSection';
import { UserManagementSection } from './sections/UserManagementSection';

interface ManagementPageProps {
  activeSection: ManagementSectionId;
  onSelectSection: (section: ManagementSectionId) => void;
  businessConfig: BusinessConfig;
  onReturnHome: () => void;
}

function ManagementWorkspaceInner({
  activeSection,
  onSelectSection,
  businessConfig,
  onReturnHome,
}: ManagementPageProps) {
  const { effectiveRole, authorizedFetch } = useAuth();
  const [adminCheckState, setAdminCheckState] = useState<
    'idle' | 'checking' | 'authorized' | 'denied'
  >('idle');
  const [adminDenialReason, setAdminDenialReason] = useState('');
  const [tallyAccess, setTallyAccess] = useState<{
    status: 'idle' | 'checking' | 'authorized' | 'denied';
    canEdit: boolean;
    error: string;
  }>({ status: 'idle', canEdit: false, error: '' });

  const allowedSections = useMemo(
    () =>
      MANAGEMENT_SECTIONS.filter((section) =>
        hasPermission(effectiveRole, section.requiredPermission)
      ),
    [effectiveRole]
  );

  const currentSection = useMemo(() => {
    const matched = allowedSections.find((section) => section.id === activeSection);
    return matched ?? allowedSections[0] ?? null;
  }, [allowedSections, activeSection]);

  const isTallySection = currentSection?.id === 'tally-forms';
  const requiresAdminVerification = Boolean(
    currentSection &&
      currentSection.requiredPermission !== Permission.VIEW_EXECUTIVE_MANAGEMENT_SECTIONS &&
      currentSection.requiredPermission !== Permission.VIEW_TALLY_CONFIG
  );

  useEffect(() => {
    if (currentSection && currentSection.id !== activeSection) {
      onSelectSection(currentSection.id);
    }
  }, [currentSection, activeSection, onSelectSection]);

  // Verify Executive/Administrator access and edit capability on backend for Tally Forms
  useEffect(() => {
    if (!isTallySection) {
      setTallyAccess({ status: 'idle', canEdit: false, error: '' });
      return;
    }

    let active = true;
    const verifyTallyAccess = async () => {
      setTallyAccess({ status: 'checking', canEdit: false, error: '' });
      try {
        const res = await authorizedFetch('/api/management/tally-forms/access');
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { canEdit?: boolean };
          setTallyAccess({
            status: 'authorized',
            canEdit: data.canEdit === true,
            error: '',
          });
          return;
        }
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setTallyAccess({
          status: 'denied',
          canEdit: false,
          error: body.error ?? 'Access to Tally Forms configuration was denied by the backend.',
        });
      } catch {
        if (!active) return;
        setTallyAccess({
          status: 'denied',
          canEdit: false,
          error: 'Unable to verify Tally Forms permissions with the backend server.',
        });
      }
    };

    void verifyTallyAccess();
    return () => {
      active = false;
    };
  }, [isTallySection, authorizedFetch]);

  // Verify Administrator-only sections on backend
  useEffect(() => {
    if (!requiresAdminVerification) {
      setAdminCheckState('idle');
      return;
    }

    let active = true;
    const verifyAdminBackend = async () => {
      setAdminCheckState('checking');
      try {
        const res = await authorizedFetch('/api/management/admin-access-check');
        if (!active) return;
        if (res.ok) {
          setAdminCheckState('authorized');
          return;
        }
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setAdminDenialReason(
          body.error ?? 'Administrator privileges are required for this Management section.'
        );
        setAdminCheckState('denied');
      } catch {
        if (!active) return;
        setAdminDenialReason('Unable to verify Administrator authorization with the backend server.');
        setAdminCheckState('denied');
      }
    };

    void verifyAdminBackend();
    return () => {
      active = false;
    };
  }, [requiresAdminVerification, authorizedFetch]);

  if (!currentSection) {
    return null;
  }

  const renderSection = () => {
    if (isTallySection) {
      if (tallyAccess.status === 'checking') {
        return (
          <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-3">
            <div className="h-4 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
            <div className="h-3 w-72 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          </div>
        );
      }

      if (tallyAccess.status === 'denied') {
        return (
          <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 flex items-start gap-4">
            <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 rounded-md shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Backend Security Enforcement
              </p>
              <h2 className="mt-1 text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                Access denied to Tally Forms configuration
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                {tallyAccess.error}
              </p>
              <button
                type="button"
                onClick={onReturnHome}
                className="mt-4 px-4 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md cursor-pointer"
              >
                Return to Home Dashboard
              </button>
            </div>
          </div>
        );
      }

      const canEditTally =
        hasPermission(effectiveRole, Permission.MANAGE_TALLY_CONFIG) && tallyAccess.canEdit;
      return <TallyFormsSection canEdit={canEditTally} />;
    }

    if (requiresAdminVerification && adminCheckState === 'checking') {
      return (
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-3">
          <div className="h-4 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          <div className="h-3 w-72 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        </div>
      );
    }

    if (requiresAdminVerification && adminCheckState === 'denied') {
      return (
        <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 flex items-start gap-4">
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 rounded-md shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Backend Administrator Enforcement
            </p>
            <h2 className="mt-1 text-base font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              Administrator access required
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {adminDenialReason}
            </p>
            <button
              type="button"
              onClick={onReturnHome}
              className="mt-4 px-4 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] rounded-md cursor-pointer"
            >
              Return to Home Dashboard
            </button>
          </div>
        </div>
      );
    }

    switch (currentSection.id) {
      case 'business-configuration':
        return <BusinessConfigSection config={businessConfig} />;
      case 'data-sources':
        return <DataSourcesSection />;
      case 'synchronisation':
        return <SynchronisationSection />;
      case 'user-management':
        return <UserManagementSection />;
      case 'access-control':
        return <AccessControlSection />;
      case 'kpi-configuration':
        return <KpiConfigSection />;
      case 'system-settings':
        return <SystemSettingsSection />;
      case 'daily-scripture':
        return <DailyScriptureSection />;
    }
  };

  const isAdministrator = effectiveRole === 'administrator';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
            {isAdministrator
              ? 'Protected Area · Administrator Configuration Centre'
              : 'Authorised Executive Oversight · Read-Only Management Scope'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-[26px] font-semibold tracking-tight text-[#0A0A0A] dark:text-[#FAFAFA]">
            Management
          </h1>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          {isAdministrator
            ? 'Central Firestore configuration · Synced across sessions & devices'
            : 'Executive accounts have read-only access to approved sections'}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <nav
          aria-label="Management Sections"
          className="xl:col-span-3 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-2"
        >
          <div className="flex xl:flex-col gap-1 overflow-x-auto xl:overflow-visible">
            {allowedSections.map((section) => {
              const Icon = section.icon;
              const isActive = section.id === currentSection.id;

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => onSelectSection(section.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs sm:text-sm text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-[#0A0A0A] dark:bg-[#1E1E22] text-white font-medium border-[#C9A227]/40 dark:border-[#D4AF37]/50'
                      : 'border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 hover:text-[#0A0A0A] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#D4AF37]' : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  />
                  <span className="truncate">
                    {section.code}. {section.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="xl:col-span-9 min-w-0">{renderSection()}</div>
      </div>
    </div>
  );
}

export function ManagementPage(props: ManagementPageProps) {
  return (
    <AccessBoundary
      requiredPermission={Permission.ACCESS_MANAGEMENT_AREA}
      areaTitle="Management"
      restrictedExplanation="The Management configuration centre controls central Tally form URLs, Google Sheets data sources, user roles, and access governance. Only authorised Executive and Administrator accounts may access permitted Management areas."
      onReturnHome={props.onReturnHome}
    >
      <ManagementWorkspaceInner {...props} />
    </AccessBoundary>
  );
}

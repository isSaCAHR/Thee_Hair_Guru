/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './modules/auth/AuthContext';
import { AuthLoadingScreen } from './modules/auth/AuthLoadingScreen';
import { SignInScreen } from './modules/auth/SignInScreen';
import { BiDataProvider } from './modules/bi-data/BiDataContext';
import { DailyScriptureProvider } from './modules/daily-scripture/DailyScriptureContext';
import { SyncStatusProvider } from './modules/google-sheets/SyncStatusContext';
import { ExecutiveDashboardPage } from './modules/executive-dashboard/ExecutiveDashboardPage';
import {
  EXECUTIVE_SECTIONS,
  type ExecutiveSectionId,
} from './modules/executive-dashboard/executiveSections';
import { HomeDashboardPage } from './modules/home-dashboard/HomeDashboardPage';
import {
  DEFAULT_BUSINESS_CONFIG,
  subscribeToBusinessConfig,
  type BusinessConfig,
} from './modules/management/businessConfigService';
import { ManagementPage } from './modules/management/ManagementPage';
import {
  MANAGEMENT_SECTIONS,
  type ManagementSectionId,
} from './modules/management/managementSections';
import { AppShell } from './modules/navigation/AppShell';
import { canAccessArea, type PrimaryAreaId } from './modules/permissions/permissions';
import { TallyConfigProvider } from './modules/tally-config/TallyConfigContext';
import { ThemeProvider } from './modules/theme/ThemeContext';

function AuthenticatedWorkspace() {
  const { effectiveRole } = useAuth();
  const [activeArea, setActiveArea] = useState<PrimaryAreaId>('home');
  const [executiveSection, setExecutiveSection] =
    useState<ExecutiveSectionId>('financial-overview');
  const [managementSection, setManagementSection] =
    useState<ManagementSectionId>('tally-forms');
  const [businessConfig, setBusinessConfig] = useState<BusinessConfig>(DEFAULT_BUSINESS_CONFIG);

  useEffect(() => {
    const unsubscribe = subscribeToBusinessConfig(
      (nextConfig) => setBusinessConfig(nextConfig),
      () => setBusinessConfig(DEFAULT_BUSINESS_CONFIG)
    );
    return () => unsubscribe();
  }, []);

  // Automatically return to Home Dashboard if role changes revoke access to the active area
  useEffect(() => {
    if (!canAccessArea(effectiveRole, activeArea)) {
      setActiveArea('home');
    }
  }, [effectiveRole, activeArea]);

  const secondaryLabel = useMemo(() => {
    if (activeArea === 'executive') {
      return EXECUTIVE_SECTIONS.find((s) => s.id === executiveSection)?.label;
    }
    if (activeArea === 'management') {
      return MANAGEMENT_SECTIONS.find((s) => s.id === managementSection)?.label;
    }
    return undefined;
  }, [activeArea, executiveSection, managementSection]);

  const handleSelectArea = (area: PrimaryAreaId) => {
    if (!canAccessArea(effectiveRole, area)) {
      return;
    }
    setActiveArea(area);
  };

  const handleNavigateToTallySettings = () => {
    if (!canAccessArea(effectiveRole, 'management')) {
      return;
    }
    setManagementSection('tally-forms');
    setActiveArea('management');
  };

  return (
    <AppShell
      activeArea={activeArea}
      secondaryLabel={secondaryLabel}
      businessName={businessConfig.businessName}
      onSelectArea={handleSelectArea}
      onNavigateToTallySettings={handleNavigateToTallySettings}
    >
      {activeArea === 'home' && (
        <HomeDashboardPage
          businessName={businessConfig.businessName}
          onNavigateToTallySettings={handleNavigateToTallySettings}
        />
      )}

      {activeArea === 'executive' && (
        <ExecutiveDashboardPage
          businessName={businessConfig.businessName}
          activeSection={executiveSection}
          onSelectSection={setExecutiveSection}
          onReturnHome={() => setActiveArea('home')}
        />
      )}

      {activeArea === 'management' && (
        <ManagementPage
          activeSection={managementSection}
          onSelectSection={setManagementSection}
          businessConfig={businessConfig}
          onReturnHome={() => setActiveArea('home')}
        />
      )}
    </AppShell>
  );
}

function AuthGate() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <SignInScreen />;
  }

  return (
    <TallyConfigProvider>
      <DailyScriptureProvider>
        <BiDataProvider>
          <SyncStatusProvider>
            <AuthenticatedWorkspace />
          </SyncStatusProvider>
        </BiDataProvider>
      </DailyScriptureProvider>
    </TallyConfigProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

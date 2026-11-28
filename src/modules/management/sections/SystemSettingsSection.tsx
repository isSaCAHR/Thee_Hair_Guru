import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  testFirestoreConnection,
} from '../../auth/firebase';

export function SystemSettingsSection() {
  const [probeState, setProbeState] = useState<'idle' | 'checking' | 'reachable' | 'offline'>(
    'idle'
  );
  const [probeMessage, setProbeMessage] = useState<string>('');

  const handleVerifyBackend = async () => {
    setProbeState('checking');
    setProbeMessage('');
    const result = await testFirestoreConnection();
    if (result.reachable) {
      setProbeState('reachable');
      setProbeMessage('Central Firestore backend is reachable and security rules are active.');
    } else {
      setProbeState('offline');
      setProbeMessage(result.error ?? 'Unable to reach Firestore backend.');
    }
  };

  return (
    <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-6">
      <div>
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
          Section H · Platform Infrastructure &amp; Governance
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          System Settings
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
          Inspect central configuration storage binding, authentication provider settings, and data persistence boundaries.
        </p>
      </div>

      <dl className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">
            Central Configuration Store
          </dt>
          <dd className="mt-1 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
            Cloud Firestore (Enterprise)
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">
            Authentication Provider
          </dt>
          <dd className="mt-1 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
            Firebase Google Sign-In
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Firebase Project ID</dt>
          <dd className="mt-1 font-mono text-xs text-neutral-700 dark:text-neutral-200 break-all">
            {FIREBASE_PROJECT_ID}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-500 dark:text-neutral-400">Firestore Database ID</dt>
          <dd className="mt-1 font-mono text-xs text-neutral-700 dark:text-neutral-200 break-all">
            {FIRESTORE_DATABASE_ID}
          </dd>
        </div>
      </dl>

      <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-neutral-600 dark:text-neutral-300">
          {probeState === 'idle' &&
            'Verify live connectivity to the central Firestore configuration store.'}
          {probeState === 'checking' && 'Verifying central Firestore connectivity…'}
          {probeState === 'reachable' && (
            <span className="text-[#8A690E] dark:text-[#E5C158] font-medium">{probeMessage}</span>
          )}
          {probeState === 'offline' && (
            <span className="text-rose-700 dark:text-rose-400 font-medium">{probeMessage}</span>
          )}
        </div>
        <button
          type="button"
          disabled={probeState === 'checking'}
          onClick={() => void handleVerifyBackend()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] dark:hover:border-[#D4AF37] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#8A690E] dark:text-[#E5C158] ${probeState === 'checking' ? 'animate-spin' : ''}`}
          />
          Verify Backend Connection
        </button>
      </div>
    </div>
  );
}

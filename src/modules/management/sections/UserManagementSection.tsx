import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import type { AssignedRole, UserAccountStatus } from '../../permissions/roles';
import {
  subscribeToUserDirectory,
  updateUserAccess,
  type DirectoryUserEntry,
} from '../userDirectoryService';

export function UserManagementSection() {
  const { user, effectiveRole, isInitialAdmin } = useAuth();
  const [users, setUsers] = useState<DirectoryUserEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [savedUid, setSavedUid] = useState<string | null>(null);

  const canManageAll = isInitialAdmin || effectiveRole === 'administrator';

  useEffect(() => {
    const unsubscribe = subscribeToUserDirectory(
      canManageAll,
      (entries) => {
        setUsers(entries);
        setError(null);
        setIsLoading(false);
      },
      (msg) => {
        setError(msg);
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [canManageAll]);

  const handleChange = async (
    entry: DirectoryUserEntry,
    nextRole: AssignedRole,
    nextStatus: UserAccountStatus
  ) => {
    setError(null);
    setSavingUid(entry.uid);
    setSavedUid(null);

    try {
      await updateUserAccess({
        targetUid: entry.uid,
        role: nextRole,
        status: nextStatus,
        canSyncAdminGrant: canManageAll,
      });
      setSavedUid(entry.uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user access.');
    } finally {
      setSavingUid(null);
    }
  };

  return (
    <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
      <div className="p-6 border-b border-neutral-200 dark:border-neutral-800">
        <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
          Section E · Central Directory &amp; Role Assignment
        </p>
        <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
          User Management
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
          Users appear automatically after signing in with Google. All new accounts default to Staff and cannot self-escalate to Executive or Administrator.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="px-6 py-3 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-400"
        >
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="p-6 space-y-3">
          <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
          <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        </div>
      ) : users.length === 0 ? (
        <div className="p-6 text-sm text-neutral-600 dark:text-neutral-300">
          No registered user profiles found yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <th className="py-3 px-6">User</th>
                <th className="py-3 px-6">Email</th>
                <th className="py-3 px-6">Assigned Role</th>
                <th className="py-3 px-6">Status</th>
                <th className="py-3 px-6 text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-sm">
              {users.map((entry) => {
                const isSelf = entry.uid === user?.uid;
                const isUpdating = savingUid === entry.uid;

                return (
                  <tr key={entry.uid} className="hover:bg-[#FBF8EE]/50 dark:hover:bg-[#D4AF37]/10">
                    <td className="py-3.5 px-6 font-medium text-[#0A0A0A] dark:text-[#FAFAFA] whitespace-nowrap">
                      {entry.displayName}
                      {isSelf && (
                        <span className="ml-2 text-xs font-normal text-neutral-500 dark:text-neutral-400">
                          (You)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-xs font-mono text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                      {entry.email ?? 'Isolated'}
                    </td>
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <select
                        aria-label={`Role for ${entry.displayName}`}
                        disabled={isSelf || isUpdating}
                        value={entry.role}
                        onChange={(e) =>
                          void handleChange(
                            entry,
                            e.target.value as AssignedRole,
                            entry.status
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37] disabled:bg-neutral-50 dark:disabled:bg-[#141416] disabled:text-neutral-500 dark:disabled:text-neutral-500"
                      >
                        <option value="staff">Staff</option>
                        <option value="executive">Executive</option>
                        <option value="administrator">Administrator</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <select
                        aria-label={`Status for ${entry.displayName}`}
                        disabled={isSelf || isUpdating}
                        value={entry.status}
                        onChange={(e) =>
                          void handleChange(
                            entry,
                            entry.role,
                            e.target.value as UserAccountStatus
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md focus:outline-none focus:border-[#C9A227] dark:focus:border-[#D4AF37] disabled:bg-neutral-50 dark:disabled:bg-[#141416] disabled:text-neutral-500 dark:disabled:text-neutral-500"
                      >
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-6 text-right text-xs whitespace-nowrap">
                      {isUpdating ? (
                        <span className="text-neutral-500 dark:text-neutral-400">Saving…</span>
                      ) : savedUid === entry.uid ? (
                        <span className="inline-flex items-center gap-1 text-[#8A690E] dark:text-[#E5C158] font-medium">
                          <Check className="w-3.5 h-3.5" />
                          Updated
                        </span>
                      ) : isSelf ? (
                        <span className="text-neutral-400 dark:text-neutral-500">Protected</span>
                      ) : (
                        <span className="text-neutral-400 dark:text-neutral-500">Synced</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

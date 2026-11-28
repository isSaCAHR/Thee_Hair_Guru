import React from 'react';
import { Check, Minus } from 'lucide-react';
import { PERMISSION_MATRIX_ROWS } from '../../permissions/permissions';
import { ROLE_DEFINITIONS } from '../../permissions/roles';

export function AccessControlSection() {
  const roles = [
    ROLE_DEFINITIONS.staff,
    ROLE_DEFINITIONS.executive,
    ROLE_DEFINITIONS.administrator,
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 space-y-5">
        <div>
          <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
            Section F · RBAC Governance &amp; Confidentiality Boundaries
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Access Control
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Defines the three access levels separating Staff from Executive financial oversight and Administrator configuration controls.
          </p>
        </div>

        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 md:grid-cols-3 gap-6">
          {roles.map((role) => (
            <div key={role.id} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
                {role.label}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {role.shortDescription}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h3 className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
            Permission Matrix
          </h3>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            Enforced by server-side Firebase ID token verification, Firestore Security Rules, and protected navigation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#1B1B1F] text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <th className="py-3 px-6">Capability</th>
                <th className="py-3 px-4">Area</th>
                <th className="py-3 px-4 text-center">Staff</th>
                <th className="py-3 px-4 text-center">Executive</th>
                <th className="py-3 px-4 text-center">Administrator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-sm">
              {PERMISSION_MATRIX_ROWS.map((row) => (
                <tr key={row.permission} className="hover:bg-[#FBF8EE]/50 dark:hover:bg-[#D4AF37]/10">
                  <td className="py-3 px-6 font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                    {row.capability}
                  </td>
                  <td className="py-3 px-4 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                    {row.area}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.staff ? (
                      <Check
                        className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] inline"
                        aria-label="Allowed"
                      />
                    ) : (
                      <Minus
                        className="w-4 h-4 text-neutral-300 dark:text-neutral-600 inline"
                        aria-label="Denied"
                      />
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.executive ? (
                      <Check
                        className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] inline"
                        aria-label="Allowed"
                      />
                    ) : (
                      <Minus
                        className="w-4 h-4 text-neutral-300 dark:text-neutral-600 inline"
                        aria-label="Denied"
                      />
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {row.administrator ? (
                      <Check
                        className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] inline"
                        aria-label="Allowed"
                      />
                    ) : (
                      <Minus
                        className="w-4 h-4 text-neutral-300 dark:text-neutral-600 inline"
                        aria-label="Denied"
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

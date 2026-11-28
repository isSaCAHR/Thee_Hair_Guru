import React from 'react';
import { ArrowLeft, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, Permission } from './permissions';
import { getRoleLabel } from './roles';

interface AccessBoundaryProps {
  requiredPermission: Permission;
  areaTitle: string;
  restrictedExplanation: string;
  onReturnHome: () => void;
  children: React.ReactNode;
}

export function AccessBoundary({
  requiredPermission,
  areaTitle,
  restrictedExplanation,
  onReturnHome,
  children,
}: AccessBoundaryProps) {
  const {
    effectiveRole,
    isAuthenticated,
    isAccountDisabled,
    isLoading,
    authError,
    signInWithGoogle,
  } = useAuth();

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-8">
        <div className="h-4 w-48 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="mt-3 h-3 w-80 bg-neutral-100 dark:bg-neutral-800 rounded animate-pulse" />
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-24 bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-md animate-pulse" />
          <div className="h-24 bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-md animate-pulse" />
          <div className="h-24 bg-neutral-50 dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 rounded-md animate-pulse" />
        </div>
      </div>
    );
  }

  if (hasPermission(effectiveRole, requiredPermission)) {
    return <>{children}</>;
  }

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="p-2.5 bg-neutral-100 dark:bg-neutral-800 text-[#0A0A0A] dark:text-[#FAFAFA] rounded-md shrink-0">
            {isAccountDisabled ? (
              <ShieldAlert className="w-5 h-5 text-rose-700 dark:text-rose-400" />
            ) : (
              <Lock className="w-5 h-5 text-[#8A690E] dark:text-[#D4AF37]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Access Boundary · {areaTitle}
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {!isAuthenticated
                ? `Sign in required to access ${areaTitle}`
                : isAccountDisabled
                  ? 'Account access has been suspended'
                  : `Insufficient permissions for ${areaTitle}`}
            </h2>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {isAccountDisabled
                ? 'Your account is currently marked as disabled in the central directory. Contact THEE HAIR GURU Management to restore access.'
                : restrictedExplanation}
            </p>

            <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Current Access Level:</span>
              <span className="font-medium text-[#0A0A0A] dark:text-[#FAFAFA]">
                {getRoleLabel(effectiveRole)}
              </span>
              {isAuthenticated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Confidential data is withheld by access policy</span>
                </>
              )}
            </div>

            {authError && (
              <p className="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">
                {authError}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0A0A0A] bg-[#C9A227] dark:bg-[#D4AF37] rounded-md hover:bg-[#B8921D] dark:hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in with Google
                </button>
              )}
              <button
                type="button"
                onClick={onReturnHome}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 rounded-md hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Return to Home Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

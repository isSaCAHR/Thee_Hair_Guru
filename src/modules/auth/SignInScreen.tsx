import React from 'react';
import { AlertCircle, Clock, Loader2, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useTheme } from '../theme/ThemeContext';

function GoogleLogoMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function SignInScreen() {
  const {
    user,
    isSigningIn,
    isAccountDisabled,
    authError,
    sessionExpired,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex flex-col lg:flex-row">
      {/* Left Brand Context Panel */}
      <div className="lg:w-[44%] bg-[#0A0A0A] dark:bg-[#0D0D10] text-neutral-200 px-6 py-10 sm:px-12 lg:px-14 lg:py-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-neutral-800">
        <div>
          <p className="font-display text-sm font-bold tracking-[0.1em] text-white">
            THEE HAIR GURU
          </p>
          <div className="mt-2 h-[2px] w-10 bg-[#D4AF37]" />
          <p className="mt-3 text-xs text-neutral-400">
            Rwanda Salon &amp; Hairdressing School · Business Intelligence
          </p>

          <h1 className="mt-10 lg:mt-16 text-2xl sm:text-3xl font-semibold tracking-tight text-white max-w-md leading-snug">
            Central operations, executive oversight, and secure access control.
          </h1>
          <p className="mt-4 text-sm text-neutral-300 leading-relaxed max-w-md">
            Sign in with your authorised Google account to access your role-specific workspace. Permissions and confidential financial boundaries are verified on the backend.
          </p>
        </div>

        <div className="mt-10 pt-6 border-t border-neutral-800 space-y-2 text-xs text-neutral-400">
          <div className="flex items-center gap-2 text-neutral-200 font-medium">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Role-Based Access Governance</span>
          </div>
          <p>
            Staff · Executive · Administrator boundaries enforced via verified Google Sign-In.
          </p>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-16 relative">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          className="absolute top-5 right-5 inline-flex items-center justify-center w-9 h-9 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] text-[#0A0A0A] dark:text-[#FAFAFA] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 hover:border-[#C9A227]/60 dark:hover:border-[#D4AF37]/60 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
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

        <div className="w-full max-w-md bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#8A690E] dark:text-[#E5C158]">
              Authenticated Access Required
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#0A0A0A] dark:text-[#FAFAFA]">
              {isAccountDisabled ? 'Account Access Suspended' : 'Sign in to THEE HAIR GURU'}
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {isAccountDisabled
                ? 'Your account is currently disabled in the central directory. Contact an Administrator to restore access.'
                : 'Use your verified Google account. New accounts default to the Staff role until elevated by an Administrator.'}
            </p>
          </div>

          {sessionExpired && (
            <div
              role="alert"
              className="p-3.5 bg-[#FBF8EE] dark:bg-[#D4AF37]/10 border border-[#C9A227]/45 dark:border-[#D4AF37]/30 rounded-md flex items-start gap-2.5 text-xs text-[#0A0A0A] dark:text-[#FAFAFA] leading-relaxed"
            >
              <Clock className="w-4 h-4 text-[#8A690E] dark:text-[#E5C158] mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Session Expired</p>
                <p className="mt-0.5 text-neutral-700 dark:text-neutral-300">
                  Your previous session expired for security. Please sign in with Google again to continue.
                </p>
              </div>
            </div>
          )}

          {authError && !sessionExpired && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-md flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {isAccountDisabled && user ? (
            <div className="space-y-4">
              <div className="text-xs text-neutral-600 dark:text-neutral-300 py-3 border-y border-neutral-100 dark:border-neutral-800">
                Signed in as{' '}
                <span className="font-mono text-[#0A0A0A] dark:text-[#FAFAFA]">{user.email}</span>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#0A0A0A] hover:bg-neutral-800 dark:bg-[#D4AF37] dark:text-[#0A0A0A] dark:hover:bg-[#E5C158] rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-[#D4AF37] dark:text-[#0A0A0A]" />
                Sign out and switch account
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-3 min-h-[48px] px-5 py-3 text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] bg-white dark:bg-[#1B1B1F] border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:border-[#C9A227] active:scale-[0.99] disabled:opacity-60 rounded-md transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#8A690E] dark:text-[#D4AF37] shrink-0" />
                    <span>Signing in with Google…</span>
                  </>
                ) : (
                  <>
                    <GoogleLogoMark />
                    <span>Sign in with Google</span>
                  </>
                )}
              </button>

              <p className="text-xs text-neutral-500 dark:text-neutral-400 text-center">
                Session persists securely across page refreshes
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from './AuthContext';
import { getRoleLabel } from '../permissions/roles';

export function UserProfileMenu() {
  const { user, profile, backendSession, effectiveRole, signOutUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const displayName = profile?.displayName || user.displayName || 'Staff Member';
  const email = user.email || 'Verified Google Account';
  const roleLabel = getRoleLabel(effectiveRole);
  const photoURL = !imgError ? user.photoURL : null;

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181B] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors cursor-pointer max-w-[260px]"
      >
        {photoURL ? (
          <img
            src={photoURL}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-7 h-7 rounded-md object-cover shrink-0 border border-neutral-200 dark:border-neutral-700"
          />
        ) : (
          <div className="w-7 h-7 rounded-md bg-[#0A0A0A] dark:bg-[#D4AF37]/15 border border-transparent dark:border-[#D4AF37]/40 text-[#D4AF37] text-xs font-semibold flex items-center justify-center shrink-0">
            {initials || 'TH'}
          </div>
        )}

        <div className="hidden sm:block text-left min-w-0">
          <div className="text-xs font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate leading-tight">
            {displayName}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate leading-tight">
            {roleLabel}
          </div>
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#141416] border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg z-40 overflow-hidden"
        >
          <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 flex items-start gap-3">
            {photoURL ? (
              <img
                src={photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-10 h-10 rounded-md object-cover shrink-0 border border-neutral-200 dark:border-neutral-700"
              />
            ) : (
              <div className="w-10 h-10 rounded-md bg-[#0A0A0A] dark:bg-[#D4AF37]/15 border border-transparent dark:border-[#D4AF37]/40 text-[#D4AF37] text-sm font-semibold flex items-center justify-center shrink-0">
                {initials || 'TH'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#0A0A0A] dark:text-[#FAFAFA] truncate">
                {displayName}
              </p>
              <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                {email}
              </p>
              <p className="text-xs text-[#8A690E] dark:text-[#E5C158] font-medium mt-1.5">
                {roleLabel}
              </p>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#1B1B1F] border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-300">
            <ShieldCheck className="w-3.5 h-3.5 text-[#8A690E] dark:text-[#D4AF37] shrink-0" />
            <span>
              {backendSession?.verified
                ? 'Verified Google session'
                : 'Authenticated via Google'}
            </span>
          </div>


          <div className="p-2">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void signOutUser();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-[#0A0A0A] dark:hover:text-white rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-neutral-500 dark:text-neutral-400 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { canAccessArea, type PrimaryAreaId } from '../permissions/permissions';
import { getRoleLabel } from '../permissions/roles';
import { PRIMARY_NAVIGATION_ITEMS } from './navigationConfig';

interface SidebarProps {
  activeArea: PrimaryAreaId;
  onSelectArea: (area: PrimaryAreaId) => void;
  businessName: string;
  onNavigateComplete?: () => void;
}

export function Sidebar({
  activeArea,
  onSelectArea,
  businessName,
  onNavigateComplete,
}: SidebarProps) {
  const { user, profile, effectiveRole, signOutUser } = useAuth();
  const [imgError, setImgError] = useState(false);

  const visibleItems = PRIMARY_NAVIGATION_ITEMS.filter((item) =>
    canAccessArea(effectiveRole, item.id)
  );

  const handleNavClick = (area: PrimaryAreaId) => {
    onSelectArea(area);
    onNavigateComplete?.();
  };

  const displayName = profile?.displayName || user?.displayName || 'Staff Member';
  const email = user?.email || '';
  const photoURL = !imgError ? user?.photoURL : null;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] dark:bg-[#09090B] text-neutral-200 select-none border-r border-neutral-800 dark:border-neutral-800/90">
      {/* Brand Zone */}
      <div className="h-16 px-5 flex items-center border-b border-neutral-800 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-[#D4AF37] rounded-xs shrink-0" aria-hidden="true" />
            <div className="font-display text-sm font-bold tracking-[0.08em] text-white truncate">
              {businessName}
            </div>
          </div>
          <div className="text-[11px] text-neutral-400 truncate mt-0.5 pl-3.5">
            Rwanda Operations
          </div>
        </div>
      </div>

      {/* Role-Protected Primary Navigation (Unauthorized areas hidden) */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
        <div className="px-2.5 pb-2 text-[11px] font-medium text-neutral-500">
          Workspaces
        </div>
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeArea === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left text-sm transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#141416] text-white font-medium border border-[#C9A227]/45 dark:bg-[#D4AF37]/15 dark:text-[#FAFAFA] dark:border-[#D4AF37]/60'
                  : 'text-neutral-300 hover:bg-neutral-900/70 hover:text-white border border-transparent'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#D4AF37]' : 'text-neutral-400'
                }`}
              />
              <span className="truncate whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Signed-in User Account & Sign-Out Footer */}
      <div className="p-4 border-t border-neutral-800 shrink-0 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {photoURL ? (
            <img
              src={photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-9 h-9 rounded-md object-cover border border-neutral-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-md bg-neutral-900 border border-[#D4AF37]/40 text-xs font-semibold text-[#D4AF37] flex items-center justify-center shrink-0">
              {initials || 'TH'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{displayName}</p>
            {email && (
              <p className="text-[11px] font-mono text-neutral-400 truncate">{email}</p>
            )}
            <p className="text-[11px] text-[#D4AF37] truncate mt-0.5">
              {getRoleLabel(effectiveRole)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-neutral-300 bg-neutral-900 hover:bg-neutral-800 hover:text-white rounded-md border border-neutral-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );
}

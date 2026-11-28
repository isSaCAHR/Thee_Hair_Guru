import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { PrimaryAreaId } from '../permissions/permissions';
import { Sidebar } from './Sidebar';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  activeArea: PrimaryAreaId;
  onSelectArea: (area: PrimaryAreaId) => void;
  businessName: string;
}

export function MobileDrawer({
  open,
  onClose,
  activeArea,
  onSelectArea,
  businessName,
}: MobileDrawerProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation Menu">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[#0A0A0A] dark:bg-[#0D0D10] shadow-xl flex flex-col">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="absolute top-3.5 right-3 z-10 p-2 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <Sidebar
          activeArea={activeArea}
          onSelectArea={onSelectArea}
          businessName={businessName}
          onNavigateComplete={onClose}
        />
      </div>
    </div>
  );
}

import { useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AdditionalInfoModal } from '@/components/layout/AdditionalInfoModal';
import { AppearanceModal } from '@/components/layout/AppearanceModal';
import { DrawerFooter, DrawerHeader, DrawerNav } from '@/components/layout/UserMenuDrawerContent';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { AuthContext } from '@/contexts/authContext';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import type { UserResponse } from '@/types/auth';

type AvatarUser = Pick<UserResponse, 'id' | 'nome' | 'possuiFoto'>;

function UserMenuDrawer({ onClose }: { onClose: () => void }) {
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const appearanceButtonRef = useRef<HTMLButtonElement>(null);
  useEscapeKey(true, onClose, isInfoOpen || isAppearanceOpen);

  useEffect(() => panelRef.current?.focus(), []);

  function handleCloseAppearance() {
    setIsAppearanceOpen(false);
    appearanceButtonRef.current?.focus();
  }

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 flex justify-end">
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={onClose}
          className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-xs animate-fade-in"
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="relative flex h-full w-[300px] max-w-[85vw] flex-col bg-elevated shadow-2xl animate-drawer-in focus:outline-none"
        >
          <DrawerHeader titleId={titleId} onClose={onClose} />
          <DrawerNav
            onClose={onClose}
            onOpenAppearance={() => setIsAppearanceOpen(true)}
            onOpenAdditionalInfo={() => setIsInfoOpen(true)}
            appearanceButtonRef={appearanceButtonRef}
          />
          <DrawerFooter onClose={onClose} />
        </div>
      </div>
      <AppearanceModal isOpen={isAppearanceOpen} onClose={handleCloseAppearance} />
      <AdditionalInfoModal isOpen={isInfoOpen} onClose={() => setIsInfoOpen(false)} />
    </>,
    document.body,
  );
}

type UserMenuButtonProps = {
  user?: AvatarUser | null;
  className?: string;
};

export function UserMenuButton({ user, className }: UserMenuButtonProps) {
  const authUser = useContext(AuthContext)?.user ?? null;
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Abrir menu da conta"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="shrink-0 rounded-full transition-[scale] duration-200 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-on-primary"
      >
        <UserAvatar user={user ?? authUser} className={className} />
      </button>
      {isOpen && <UserMenuDrawer onClose={close} />}
    </>
  );
}

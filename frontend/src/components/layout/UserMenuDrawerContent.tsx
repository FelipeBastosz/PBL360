import { type ComponentType, type RefObject, type SVGProps } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AdjustmentsHorizontalIcon,
  ArrowRightStartOnRectangleIcon,
  BookOpenIcon,
  InformationCircleIcon,
  SwatchIcon,
  TagIcon,
  UserIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useAuth } from '@/hooks/useAuth';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { ROUTES } from '@/routes/paths';
import { cn } from '@/utils/cn';

type MenuItem = {
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  to?: string;
};

const ITEM_CLASS =
  'flex w-full items-center gap-4 rounded-xl px-3 py-3 text-base font-semibold text-brand-accent';

function menuItems(isProfessor: boolean): MenuItem[] {
  return [
    { label: 'Meu Perfil', Icon: UserIcon, to: ROUTES.myAccount },
    { label: 'Minhas Turmas', Icon: BookOpenIcon, to: ROUTES.rooms },
    ...(isProfessor
      ? [
          {
            label: 'Minhas Fórmulas',
            Icon: AdjustmentsHorizontalIcon,
            to: ROUTES.myFormulas,
          },
          {
            label: 'Minhas Marcações',
            Icon: TagIcon,
            to: ROUTES.behaviorTags,
          },
        ]
      : []),
  ];
}

function MenuEntry({ item, onNavigate }: { item: MenuItem; onNavigate: () => void }) {
  const content = (
    <>
      <item.Icon className="size-6 shrink-0" aria-hidden />
      <span className="flex-1 text-left">{item.label}</span>
    </>
  );

  if (!item.to) {
    return (
      <div aria-disabled className={cn(ITEM_CLASS, 'cursor-not-allowed opacity-50')}>
        {content}
        <span className="rounded-full bg-subtle px-2 py-0.5 text-[10px] font-bold text-muted">
          Em breve
        </span>
      </div>
    );
  }

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className={cn(
        ITEM_CLASS,
        'transition-colors duration-200 hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand-accent',
      )}
    >
      {content}
    </Link>
  );
}

export function DrawerHeader({ titleId, onClose }: { titleId: string; onClose: () => void }) {
  const { user } = useAuth();

  return (
    <div className="flex items-center gap-3 border-b border-brand-primary-border bg-brand-primary px-6 py-6 text-brand-on-primary">
      <UserAvatar user={user} className="size-11" />
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="truncate text-lg leading-tight font-semibold">
          {user?.nome}
        </h2>
        {user?.matricula && (
          <p className="truncate text-sm text-brand-on-primary/80">Matrícula: {user.matricula}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar menu"
        className="-mr-2 rounded-full p-2 transition-[background-color,scale] duration-200 hover:bg-brand-on-primary/10 active:scale-90 focus-visible:outline-2 focus-visible:outline-brand-on-primary"
      >
        <XMarkIcon className="size-6" aria-hidden />
      </button>
    </div>
  );
}

type DrawerNavProps = {
  onClose: () => void;
  onOpenAdditionalInfo: () => void;
  onOpenAppearance: () => void;
  appearanceButtonRef: RefObject<HTMLButtonElement | null>;
};

export function DrawerNav({
  onClose,
  onOpenAdditionalInfo,
  onOpenAppearance,
  appearanceButtonRef,
}: DrawerNavProps) {
  const { user } = useAuth();
  const { preferences } = useUserPreferences();

  return (
    <nav aria-label="Minha conta" className="flex-1 overflow-y-auto px-3 pt-6 pb-2">
      <p className="px-3 text-xs font-bold tracking-widest text-brand-300 uppercase">Minha conta</p>
      <div className="mt-2 flex flex-col gap-1">
        {menuItems(user?.tipo === 'PROFESSOR').map((item) => (
          <MenuEntry key={item.label} item={item} onNavigate={onClose} />
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-1 border-t border-border-subtle pt-4">
        <button
          ref={appearanceButtonRef}
          type="button"
          onClick={onOpenAppearance}
          className={cn(
            ITEM_CLASS,
            'transition-colors duration-200 hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand-accent',
          )}
        >
          <SwatchIcon className="size-6 shrink-0" aria-hidden />
          <span className="flex-1 text-left">Personalização</span>
          <span
            aria-hidden
            style={{ backgroundColor: preferences.cor }}
            className="size-4 shrink-0 rounded-full border border-black/15 shadow-xs dark:border-white/25"
          />
        </button>
        <button
          type="button"
          onClick={onOpenAdditionalInfo}
          className={cn(
            ITEM_CLASS,
            'transition-colors duration-200 hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand-accent',
          )}
        >
          <InformationCircleIcon className="size-6 shrink-0" aria-hidden />
          <span className="flex-1 text-left">Informações adicionais</span>
        </button>
      </div>
    </nav>
  );
}

export function DrawerFooter({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { logout } = useAuth();

  function handleLogout() {
    onClose();
    logout();
    navigate(ROUTES.login, { replace: true });
  }

  return (
    <div className="border-t border-border-subtle px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button
        type="button"
        onClick={handleLogout}
        className={cn(
          ITEM_CLASS,
          'text-danger transition-colors duration-200 hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-danger',
        )}
      >
        <ArrowRightStartOnRectangleIcon className="size-6 shrink-0" aria-hidden />
        <span className="flex-1 text-left">Sair da conta</span>
      </button>
    </div>
  );
}

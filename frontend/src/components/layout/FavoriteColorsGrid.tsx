import { type KeyboardEvent, type RefObject, useEffect, useRef } from 'react';
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { FAVORITE_COLORS_LIMIT_MESSAGE } from '@/contexts/preferencesContext';
import { cn } from '@/utils/cn';
import { getBestContrastColor } from '@/utils/colorMath';
import { getNextGridIndex } from '@/utils/gridNavigation';
import { getColorDisplayName, MAX_FAVORITE_COLORS, normalizeHexColor } from '@/utils/themePalette';

const FAVORITE_SWATCH_COLUMNS = 5;

type PendingFocusTarget = {
  hex: string;
  index: number;
};

function useFavoriteRemovalFocus(
  favorites: readonly string[],
  buttonsRef: RefObject<Array<HTMLButtonElement | null>>,
  emptyStateRef: RefObject<HTMLParagraphElement | null>,
) {
  const pendingFocusRef = useRef<PendingFocusTarget | null>(null);

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || favorites.includes(pending.hex)) return;
    pendingFocusRef.current = null;

    if (favorites.length === 0) {
      emptyStateRef.current?.focus();
      return;
    }
    const nextIndex = Math.min(pending.index, favorites.length - 1);
    buttonsRef.current[nextIndex]?.focus();
  }, [favorites, buttonsRef, emptyStateRef]);

  return {
    scheduleFocusAfterRemove: (hex: string, index: number) => {
      pendingFocusRef.current = { hex, index };
    },
    clearPendingFocus: () => {
      pendingFocusRef.current = null;
    },
  };
}

function RemoveFavoriteButton({
  displayName,
  onRemove,
}: {
  displayName: string;
  onRemove: () => void;
}) {
  const label = `Remover ${displayName} das cores favoritas`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      className="absolute -top-1.5 -right-1.5 z-10 flex size-5 items-center justify-center rounded-full border border-border bg-elevated text-ink shadow-xs transition-colors duration-150 after:absolute after:-inset-1 after:rounded-full after:content-[''] hover:border-danger hover:bg-danger-soft hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-accent"
    >
      <XMarkIcon className="size-3" strokeWidth={2.5} aria-hidden />
    </button>
  );
}

function FavoriteColorSwatch({
  hex,
  isSelected,
  buttonRef,
  onSelect,
  onRemove,
  onKeyDown,
}: {
  hex: string;
  isSelected: boolean;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onRemove: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const displayName = getColorDisplayName(hex);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        role="radio"
        aria-checked={isSelected}
        aria-label={`Aplicar cor favorita ${displayName}`}
        title={displayName}
        style={{ backgroundColor: hex, color: getBestContrastColor(hex) }}
        onClick={onSelect}
        onKeyDown={onKeyDown}
        className={cn(
          'flex h-7 w-full items-center justify-center rounded-lg border border-black/15 transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent dark:border-white/25',
          isSelected && 'ring-2 ring-brand-accent ring-offset-2 ring-offset-elevated',
        )}
      >
        {isSelected && <CheckIcon className="size-3.5" strokeWidth={2.75} aria-hidden />}
      </button>
      <RemoveFavoriteButton displayName={displayName} onRemove={onRemove} />
    </div>
  );
}

function FavoriteColorsHeader({
  count,
  highlightLimit,
}: {
  count: number;
  highlightLimit: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <p id="appearance-favorite-colors-label" className="text-xs font-semibold text-muted">
        Cores favoritas
      </p>
      <span
        className={cn('text-[11px] font-semibold', highlightLimit ? 'text-warning' : 'text-muted')}
      >
        {count}/{MAX_FAVORITE_COLORS}
      </span>
    </div>
  );
}

function FavoriteColorsEmptyState({
  emptyStateRef,
}: {
  emptyStateRef: RefObject<HTMLParagraphElement | null>;
}) {
  return (
    <p
      ref={emptyStateRef}
      tabIndex={-1}
      className="mt-2 rounded-xl border border-dashed border-border bg-subtle/40 px-3 py-2.5 text-xs text-muted focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent"
    >
      Nenhuma cor favorita salva. Clique em Favoritar para guardar até {MAX_FAVORITE_COLORS} cores.
    </p>
  );
}

function FavoriteColorsLimitNotice() {
  return (
    <p
      id="favorite-colors-limit-message"
      role="status"
      className="mt-2 rounded-lg border border-warning-line/60 bg-warning-soft px-2.5 py-1.5 text-[11px] font-medium text-warning"
    >
      {FAVORITE_COLORS_LIMIT_MESSAGE}
    </p>
  );
}

type FavoriteColorsListProps = {
  favorites: readonly string[];
  normalizedSelected: string;
  buttonsRef: RefObject<Array<HTMLButtonElement | null>>;
  onSelect: (hex: string) => void;
  onRemove: (hex: string, index: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, index: number) => void;
};

function FavoriteColorsList({
  favorites,
  normalizedSelected,
  buttonsRef,
  onSelect,
  onRemove,
  onKeyDown,
}: FavoriteColorsListProps) {
  return (
    <div
      role="radiogroup"
      aria-labelledby="appearance-favorite-colors-label"
      className="mt-2 grid grid-cols-5 gap-2.5"
    >
      {favorites.map((hex, index) => (
        <FavoriteColorSwatch
          key={hex}
          hex={hex}
          isSelected={normalizedSelected === hex}
          buttonRef={(el) => {
            buttonsRef.current[index] = el;
          }}
          onSelect={() => onSelect(hex)}
          onRemove={() => onRemove(hex, index)}
          onKeyDown={(event) => onKeyDown(event, index)}
        />
      ))}
    </div>
  );
}

type FavoriteColorsGridProps = {
  favorites: readonly string[];
  selectedHex: string;
  showLimitNotice?: boolean;
  onSelect: (hex: string) => void;
  onRemove: (hex: string) => void;
};

export function FavoriteColorsGrid({
  favorites,
  selectedHex,
  showLimitNotice = false,
  onSelect,
  onRemove,
}: FavoriteColorsGridProps) {
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const emptyStateRef = useRef<HTMLParagraphElement | null>(null);
  const { scheduleFocusAfterRemove, clearPendingFocus } = useFavoriteRemovalFocus(
    favorites,
    buttonsRef,
    emptyStateRef,
  );
  const normalizedSelected = normalizeHexColor(selectedHex);
  const isLimitNoticeActive = showLimitNotice && favorites.length >= MAX_FAVORITE_COLORS;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIndex = getNextGridIndex(event.key, index, favorites.length, FAVORITE_SWATCH_COLUMNS);
    if (nextIndex === null) return;
    event.preventDefault();
    buttonsRef.current[nextIndex]?.focus();
  }

  function handleSelect(hex: string) {
    clearPendingFocus();
    onSelect(hex);
  }

  function handleRemove(hex: string, index: number) {
    scheduleFocusAfterRemove(hex, index);
    onRemove(hex);
  }

  return (
    <div className="mt-4">
      <FavoriteColorsHeader count={favorites.length} highlightLimit={isLimitNoticeActive} />
      {favorites.length === 0 ? (
        <FavoriteColorsEmptyState emptyStateRef={emptyStateRef} />
      ) : (
        <FavoriteColorsList
          favorites={favorites}
          normalizedSelected={normalizedSelected}
          buttonsRef={buttonsRef}
          onSelect={handleSelect}
          onRemove={handleRemove}
          onKeyDown={handleKeyDown}
        />
      )}
      {isLimitNoticeActive && <FavoriteColorsLimitNotice />}
    </div>
  );
}

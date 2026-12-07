import { type KeyboardEvent, useRef } from 'react';
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/utils/cn';
import { getBestContrastColor } from '@/utils/colorMath';
import { getNextGridIndex } from '@/utils/gridNavigation';
import { getColorDisplayName, MAX_FAVORITE_COLORS, normalizeHexColor } from '@/utils/themePalette';

const FAVORITE_SWATCH_COLUMNS = 5;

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
      className="absolute -top-1.5 -right-1.5 z-10 flex size-4 items-center justify-center rounded-full border border-border bg-elevated text-ink shadow-xs transition-colors duration-150 hover:border-danger hover:bg-danger-soft hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-accent"
    >
      <XMarkIcon className="size-2.5" strokeWidth={2.5} aria-hidden />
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
    <div className="group relative">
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

function FavoriteColorsEmptyState() {
  return (
    <p className="mt-2 rounded-xl border border-dashed border-border bg-subtle/40 px-3 py-2.5 text-xs text-muted">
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
      Limite de {MAX_FAVORITE_COLORS} cores favoritas atingido. Remova uma cor para salvar outra.
    </p>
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
  const normalizedSelected = normalizeHexColor(selectedHex);
  const isLimitNoticeActive = showLimitNotice && favorites.length >= MAX_FAVORITE_COLORS;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const nextIndex = getNextGridIndex(event.key, index, favorites.length, FAVORITE_SWATCH_COLUMNS);
    if (nextIndex === null) return;
    event.preventDefault();
    buttonsRef.current[nextIndex]?.focus();
  }

  return (
    <div className="mt-4">
      <FavoriteColorsHeader count={favorites.length} highlightLimit={isLimitNoticeActive} />
      {favorites.length === 0 ? (
        <FavoriteColorsEmptyState />
      ) : (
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
              onRemove={() => onRemove(hex)}
              onKeyDown={(event) => handleKeyDown(event, index)}
            />
          ))}
        </div>
      )}
      {isLimitNoticeActive && <FavoriteColorsLimitNotice />}
    </div>
  );
}

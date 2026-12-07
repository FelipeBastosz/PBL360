import { useState } from 'react';
import { StarIcon as StarIconOutline } from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import { cn } from '@/utils/cn';
import { hexToHsv, hsvToHex, type HsvColor } from '@/utils/colorMath';
import { getColorDisplayName, normalizeHexColor } from '@/utils/themePalette';
import { ColorSpectrumArea, HueSlider } from './ColorPickerControls';
import { HexRgbInputs } from './ColorPickerInputs';
import { EyedropperButton } from './EyedropperButton';

function resolveHsv(normalized: string, anchor: HsvColor | null): HsvColor {
  const fromHex = hexToHsv(normalized);
  if (!anchor) return fromHex;
  if (hsvToHex(anchor) === normalized) return anchor;
  if (fromHex.s === 0 || fromHex.v === 0) return { ...fromHex, h: anchor.h };
  return fromHex;
}

type UseColorPickerHsvOptions = {
  normalized: string;
  onPreview: (hex: string) => void;
  onCommit: (hex: string) => void;
  onCancelPreview: () => void;
};

function useColorPickerHsv({
  normalized,
  onPreview,
  onCommit,
  onCancelPreview,
}: UseColorPickerHsvOptions) {
  const [draft, setDraft] = useState<{ source: string; hsv: HsvColor } | null>(null);
  const [lastHsv, setLastHsv] = useState<HsvColor | null>(null);
  const baseHsv = resolveHsv(normalized, lastHsv);
  const hsv = draft?.source === normalized ? draft.hsv : baseHsv;

  const previewHsv = (next: HsvColor) => {
    setDraft({ source: normalized, hsv: next });
    onPreview(hsvToHex(next));
  };

  const previewDirectHex = (rawHex: string) => {
    const nextHex = normalizeHexColor(rawHex);
    setDraft({ source: normalized, hsv: resolveHsv(nextHex, hsv) });
    onPreview(nextHex);
  };

  const commitHsv = (next: HsvColor) => {
    setLastHsv(next);
    setDraft(null);
    onCommit(hsvToHex(next));
  };

  const commitDirectHex = (rawHex: string) => {
    const nextHex = normalizeHexColor(rawHex);
    setLastHsv(resolveHsv(nextHex, hsv));
    setDraft(null);
    onCommit(nextHex);
  };

  const cancelPreview = () => {
    setDraft(null);
    onCancelPreview();
  };

  return {
    hsv,
    currentHex: hsvToHex(hsv),
    previewHsv,
    previewDirectHex,
    commitHsv,
    commitDirectHex,
    cancelPreview,
  };
}

function FavoriteColorToggleButton({
  colorHex,
  isFavorite,
  onToggle,
}: {
  colorHex: string;
  isFavorite: boolean;
  onToggle: () => void;
}) {
  const colorName = getColorDisplayName(colorHex);
  const ariaLabel = isFavorite ? `Desfavoritar cor ${colorName}` : `Favoritar cor ${colorName}`;
  const title = isFavorite ? 'Remover dos favoritos' : 'Favoritar cor atual';

  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      aria-label={ariaLabel}
      title={title}
      onClick={onToggle}
      className={cn(
        'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent',
        isFavorite
          ? 'border-brand-border bg-brand-soft text-brand-accent hover:bg-brand-soft-hover'
          : 'border-border bg-subtle/60 text-ink hover:border-brand-border hover:bg-brand-soft hover:text-brand-accent',
      )}
    >
      {isFavorite ? (
        <StarIconSolid className="size-3.5 shrink-0" aria-hidden />
      ) : (
        <StarIconOutline className="size-3.5 shrink-0" aria-hidden />
      )}
      <span>{isFavorite ? 'Favorita' : 'Favoritar'}</span>
    </button>
  );
}

function ColorPickerHeader({
  currentHex,
  favoriteColors,
  onToggleFavorite,
}: {
  currentHex: string;
  favoriteColors: readonly string[];
  onToggleFavorite?: (hex: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p id="appearance-color-label" className="text-xs font-semibold text-muted">
        Cor do sistema
      </p>
      {onToggleFavorite && (
        <FavoriteColorToggleButton
          colorHex={currentHex}
          isFavorite={favoriteColors.includes(currentHex)}
          onToggle={() => onToggleFavorite(currentHex)}
        />
      )}
    </div>
  );
}

type ColorPickerProps = {
  selectedHex: string;
  favoriteColors?: readonly string[];
  className?: string;
  onPreview: (hex: string) => void;
  onCommit: (hex: string) => void;
  onCancelPreview: () => void;
  onToggleFavorite?: (hex: string) => void;
};

export function ColorPicker(props: ColorPickerProps) {
  const { selectedHex, favoriteColors = [], className = 'mt-4', onToggleFavorite } = props;
  const state = useColorPickerHsv({
    normalized: normalizeHexColor(selectedHex),
    onPreview: props.onPreview,
    onCommit: props.onCommit,
    onCancelPreview: props.onCancelPreview,
  });

  return (
    <div className={className}>
      <ColorPickerHeader
        currentHex={state.currentHex}
        favoriteColors={favoriteColors}
        onToggleFavorite={onToggleFavorite}
      />
      <div
        role="group"
        aria-labelledby="appearance-color-label"
        className="mt-2 rounded-2xl border border-border-subtle bg-card p-3 shadow-xs dark:bg-surface/60"
      >
        <ColorSpectrumArea
          hsv={state.hsv}
          currentHex={state.currentHex}
          onChange={state.previewHsv}
          onCommit={state.commitHsv}
          onCancel={state.cancelPreview}
        />
        <div className="mt-3 flex items-center gap-3">
          <EyedropperButton hex={state.currentHex} onPick={state.commitDirectHex} />
          <div className="flex flex-1 flex-col gap-2">
            <HueSlider
              hue={state.hsv.h}
              onChange={(h) => state.previewHsv({ ...state.hsv, h })}
              onCommit={(h) => state.commitHsv({ ...state.hsv, h })}
              onCancel={state.cancelPreview}
            />
          </div>
        </div>
        <HexRgbInputs
          hex={state.currentHex}
          onPreviewHex={state.previewDirectHex}
          onCommitHex={state.commitDirectHex}
          onCancelPreview={state.cancelPreview}
        />
      </div>
    </div>
  );
}

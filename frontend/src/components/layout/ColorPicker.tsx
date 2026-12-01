import { useState } from 'react';
import { hexToHsv, hsvToHex, type HsvColor } from '@/utils/colorMath';
import { normalizeHexColor } from '@/utils/themePalette';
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

type ColorPickerProps = {
  selectedHex: string;
  onPreview: (hex: string) => void;
  onCommit: (hex: string) => void;
  onCancelPreview: () => void;
};

export function ColorPicker({
  selectedHex,
  onPreview,
  onCommit,
  onCancelPreview,
}: ColorPickerProps) {
  const normalized = normalizeHexColor(selectedHex);
  const state = useColorPickerHsv({ normalized, onPreview, onCommit, onCancelPreview });

  return (
    <div className="mt-4">
      <p id="appearance-color-label" className="text-xs font-semibold text-muted">
        Cor do sistema
      </p>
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

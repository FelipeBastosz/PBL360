import { type KeyboardEvent, useRef } from 'react';
import { clamp, type HsvColor, hsvToHex } from '@/utils/colorMath';
import { useDebouncedCommit, usePointerDrag } from './usePointerDrag';

const HUE_GRADIENT =
  'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)';

function getSpectrumKeyDelta(key: string): { ds: number; dv: number } | null {
  if (key === 'ArrowRight') return { ds: 0.05, dv: 0 };
  if (key === 'ArrowLeft') return { ds: -0.05, dv: 0 };
  if (key === 'ArrowUp') return { ds: 0, dv: 0.05 };
  if (key === 'ArrowDown') return { ds: 0, dv: -0.05 };
  return null;
}

function SpectrumOverlays({ hsv, currentHex }: { hsv: HsvColor; currentHex: string }) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(to right, #FFFFFF, transparent)' }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: 'linear-gradient(to top, #000000, transparent)' }}
      />
      <span
        aria-hidden
        style={{
          left: `${hsv.s * 100}%`,
          top: `${(1 - hsv.v) * 100}%`,
          backgroundColor: currentHex,
        }}
        className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
      />
    </>
  );
}

type ColorSpectrumAreaProps = {
  hsv: HsvColor;
  currentHex: string;
  onChange: (next: HsvColor) => void;
  onCommit: (next: HsvColor) => void;
  onCancel: () => void;
};

export function ColorSpectrumArea({
  hsv,
  currentHex,
  onChange,
  onCommit,
  onCancel,
}: ColorSpectrumAreaProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const debouncedCommit = useDebouncedCommit(onCommit);
  const dragHandlers = usePointerDrag({
    ref: areaRef,
    mapPoint: ({ x, y }) => ({ h: hsv.h, s: x, v: 1 - y }),
    onChange,
    onCommit,
    onCancel,
    onDragStart: debouncedCommit.cancel,
  });

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta = getSpectrumKeyDelta(event.key);
    if (!delta) return;
    event.preventDefault();
    const next: HsvColor = {
      h: hsv.h,
      s: clamp(hsv.s + delta.ds, 0, 1),
      v: clamp(hsv.v + delta.dv, 0, 1),
    };
    onChange(next);
    debouncedCommit.schedule(next);
  }

  return (
    <div
      ref={areaRef}
      role="slider"
      tabIndex={0}
      aria-label="Saturação e brilho"
      aria-valuetext={currentHex}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)}
      onKeyDown={handleKeyDown}
      onBlur={debouncedCommit.flush}
      {...dragHandlers}
      style={{ backgroundColor: `hsl(${Math.round(hsv.h)}, 100%, 50%)` }}
      className="relative h-44 w-full cursor-crosshair touch-none overflow-hidden rounded-xl select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent"
    >
      <SpectrumOverlays hsv={hsv} currentHex={currentHex} />
    </div>
  );
}

type HueSliderProps = {
  hue: number;
  onChange: (nextHue: number) => void;
  onCommit: (nextHue: number) => void;
  onCancel: () => void;
};

function getHueKeyStep(key: string): number {
  if (key === 'ArrowRight' || key === 'ArrowUp') return 6;
  if (key === 'ArrowLeft' || key === 'ArrowDown') return -6;
  return 0;
}

export function HueSlider({ hue, onChange, onCommit, onCancel }: HueSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const debouncedCommit = useDebouncedCommit(onCommit);
  const dragHandlers = usePointerDrag({
    ref: trackRef,
    mapPoint: ({ x }) => Math.round(clamp(x, 0, 1) * 360),
    onChange,
    onCommit,
    onCancel,
    onDragStart: debouncedCommit.cancel,
  });

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = getHueKeyStep(event.key);
    if (step === 0) return;
    event.preventDefault();
    const nextHue = clamp(Math.round(hue) + step, 0, 360);
    onChange(nextHue);
    debouncedCommit.schedule(nextHue);
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Matiz"
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(hue)}
      onKeyDown={handleKeyDown}
      onBlur={debouncedCommit.flush}
      {...dragHandlers}
      style={{ background: HUE_GRADIENT }}
      className="relative h-3.5 w-full cursor-pointer touch-none rounded-full select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent"
    >
      <span
        aria-hidden
        style={{
          left: `${(clamp(hue, 0, 360) / 360) * 100}%`,
          backgroundColor: hsvToHex({ h: hue, s: 1, v: 1 }),
        }}
        className="pointer-events-none absolute top-1/2 size-4.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
      />
    </div>
  );
}

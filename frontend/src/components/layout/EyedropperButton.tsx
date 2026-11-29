import { getBestContrastColor } from '@/utils/colorMath';

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperConstructor {
  new (): { open: () => Promise<EyeDropperResult> };
}

type WindowWithEyeDropper = Window & { EyeDropper?: EyeDropperConstructor };

function EyedropperIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="m2 22 1-1h3l9-9" />
      <path d="M3 21v-3l9-9" />
      <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
    </svg>
  );
}

export function EyedropperButton({
  hex,
  onPick,
}: {
  hex: string;
  onPick: (pickedHex: string) => void;
}) {
  const supportsEyeDropper =
    typeof window !== 'undefined' &&
    typeof (window as WindowWithEyeDropper).EyeDropper === 'function';

  if (!supportsEyeDropper) {
    return (
      <span
        role="img"
        aria-label={`Cor atual: ${hex}`}
        title={`Cor atual: ${hex}`}
        style={{ backgroundColor: hex }}
        className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-black/15 shadow-xs dark:border-white/20"
      />
    );
  }

  async function handleClick() {
    const EyeDropperApi = (window as WindowWithEyeDropper).EyeDropper;
    if (!EyeDropperApi) return;
    try {
      const result = await new EyeDropperApi().open();
      if (result?.sRGBHex) onPick(result.sRGBHex);
    } catch {
      // User cancelled eyedropper selection.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      aria-label="Selecionar cor da tela"
      title="Selecionar cor da tela"
      style={{ backgroundColor: hex, color: getBestContrastColor(hex) }}
      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-black/15 shadow-xs transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent dark:border-white/20"
    >
      <EyedropperIcon className="size-4.5" />
    </button>
  );
}

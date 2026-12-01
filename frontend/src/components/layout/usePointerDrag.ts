import { type PointerEvent, type RefObject, useCallback, useEffect, useRef } from 'react';
import { clamp } from '@/utils/colorMath';

const DEFAULT_COMMIT_DELAY_MS = 150;

function getRelativePoint(element: HTMLElement | null, clientX: number, clientY: number) {
  if (!element) return { x: 0, y: 0 };
  const rect = element.getBoundingClientRect();
  return {
    x: rect.width > 0 ? clamp((clientX - rect.left) / rect.width, 0, 1) : 0,
    y: rect.height > 0 ? clamp((clientY - rect.top) / rect.height, 0, 1) : 0,
  };
}

type UsePointerDragOptions<T> = {
  ref: RefObject<HTMLDivElement | null>;
  mapPoint: (point: { x: number; y: number }) => T;
  onChange: (next: T) => void;
  onCommit: (next: T) => void;
  onCancel?: () => void;
  onDragStart?: () => void;
};

export function usePointerDrag<T>({
  ref,
  mapPoint,
  onChange,
  onCommit,
  onCancel,
  onDragStart,
}: UsePointerDragOptions<T>) {
  const draggingRef = useRef(false);
  const read = (event: PointerEvent<HTMLDivElement>) =>
    mapPoint(getRelativePoint(ref.current, event.clientX, event.clientY));

  const cancelDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    onCancel?.();
  };

  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      onDragStart?.();
      draggingRef.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      onChange(read(event));
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (draggingRef.current) onChange(read(event));
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
      onCommit(read(event));
    },
    onPointerCancel: cancelDrag,
    onLostPointerCapture: cancelDrag,
  };
}

export function useDebouncedCommit<T>(
  onCommit: (next: T) => void,
  delayMs = DEFAULT_COMMIT_DELAY_MS,
) {
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<{ value: T } | null>(null);
  const onCommitRef = useRef(onCommit);

  useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
  }, []);

  const flush = useCallback(() => {
    const pending = pendingRef.current;
    cancel();
    if (pending) onCommitRef.current(pending.value);
  }, [cancel]);

  const schedule = useCallback(
    (next: T) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      pendingRef.current = { value: next };
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) onCommitRef.current(pending.value);
      }, delayMs);
    },
    [delayMs],
  );

  useEffect(() => cancel, [cancel]);

  return { schedule, flush, cancel };
}

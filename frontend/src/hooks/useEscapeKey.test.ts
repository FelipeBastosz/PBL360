import { renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useEscapeKey } from './useEscapeKey';

describe('useEscapeKey', () => {
  it('calls onClose when Escape is pressed while open', async () => {
    const onClose = vi.fn();
    renderHook(() => useEscapeKey(true, onClose));

    await userEvent.keyboard('{Escape}');

    expect(onClose.mock.calls).toEqual([[]]);
  });

  it('ignores other keys', async () => {
    const onClose = vi.fn();
    renderHook(() => useEscapeKey(true, onClose));

    await userEvent.keyboard('{Enter}a');

    expect(onClose.mock.calls).toEqual([]);
  });

  it('does nothing while the modal is closed or the hook is disabled', async () => {
    const onClose = vi.fn();
    renderHook(() => useEscapeKey(false, onClose));
    renderHook(() => useEscapeKey(true, onClose, true));

    await userEvent.keyboard('{Escape}');

    expect(onClose.mock.calls).toEqual([]);
  });

  it('stops listening once unmounted', async () => {
    const onClose = vi.fn();
    const { unmount } = renderHook(() => useEscapeKey(true, onClose));
    unmount();

    await userEvent.keyboard('{Escape}');

    expect(onClose.mock.calls).toEqual([]);
  });
});

import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ColorPicker } from './ColorPicker';
import { ColorSwatchGrid } from './ColorSwatchGrid';

type EyeDropperMock = new () => { open: () => Promise<{ sRGBHex: string }> };

function mockElementRect(element: HTMLElement, width = 200, height = 100) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
}

afterEach(() => {
  delete (window as Window & { EyeDropper?: EyeDropperMock }).EyeDropper;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ColorPicker pointer drag and cancel behavior', () => {
  it('previews during pointerDown/pointerMove without committing, then commits once on pointerUp', () => {
    const onPreview = vi.fn();
    const onCommit = vi.fn();
    const onCancelPreview = vi.fn();

    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    mockElementRect(spectrum, 100, 100);

    fireEvent.pointerDown(spectrum, { clientX: 50, clientY: 50, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(spectrum, { clientX: 100, clientY: 0, pointerId: 1, isPrimary: true });

    expect(onPreview).toHaveBeenCalledTimes(2);
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.pointerUp(spectrum, { clientX: 100, clientY: 0, pointerId: 1, isPrimary: true });

    expect(onCommit).toHaveBeenCalledOnce();
    expect(onCommit).toHaveBeenCalledWith('#0000FF');
    expect(onCancelPreview).not.toHaveBeenCalled();
  });

  it('ignores right-click mouse events and non-primary pointers on pointerDown', () => {
    const onPreview = vi.fn();
    const onCommit = vi.fn();
    const onCancelPreview = vi.fn();

    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    mockElementRect(spectrum, 100, 100);

    // Secondary mouse button (right-click)
    fireEvent.pointerDown(spectrum, {
      clientX: 100,
      clientY: 0,
      pointerId: 1,
      isPrimary: true,
      pointerType: 'mouse',
      button: 2,
    });
    fireEvent.pointerMove(spectrum, { clientX: 50, clientY: 50, pointerId: 1, isPrimary: true });
    fireEvent.pointerUp(spectrum, { clientX: 50, clientY: 50, pointerId: 1, isPrimary: true });

    // Non-primary pointer (e.g. second touch finger)
    fireEvent.pointerDown(spectrum, {
      clientX: 100,
      clientY: 0,
      pointerId: 2,
      isPrimary: false,
      pointerType: 'touch',
      button: 0,
    });
    fireEvent.pointerMove(spectrum, { clientX: 50, clientY: 50, pointerId: 2, isPrimary: false });
    fireEvent.pointerUp(spectrum, { clientX: 50, clientY: 50, pointerId: 2, isPrimary: false });

    expect(onPreview).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
    expect(onCancelPreview).not.toHaveBeenCalled();
  });

  it('cancels preview without committing on pointerCancel', () => {
    const onPreview = vi.fn();
    const onCommit = vi.fn();
    const onCancelPreview = vi.fn();

    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    mockElementRect(spectrum, 100, 100);

    fireEvent.pointerDown(spectrum, { clientX: 100, clientY: 0, pointerId: 1, isPrimary: true });
    expect(onPreview).toHaveBeenCalledWith('#0000FF');

    fireEvent.pointerCancel(spectrum, { pointerId: 1 });

    expect(onCommit).not.toHaveBeenCalled();
    expect(onCancelPreview).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Código hexadecimal da cor')).toHaveValue('#000077');
  });
});

describe('ColorPicker state synchronization, hue preservation, and HueSlider edge', () => {
  it('syncs cleanly when returning to #000077 after picking another color and on rollback', async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    const onCommit = vi.fn();
    const onCancelPreview = vi.fn();

    const { rerender } = render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(hexInput);
    await user.type(hexInput, '#0F766E');
    expect(onCommit).toHaveBeenCalledWith('#0F766E');

    rerender(
      <ColorPicker
        selectedHex="#0F766E"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );
    expect(hexInput).toHaveValue('#0F766E');

    // Simulate restoring default color (#000077) or rolling back after failed PUT
    rerender(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );
    expect(hexInput).toHaveValue('#000077');
    expect(screen.getByLabelText('Azul (B)')).toHaveValue('119');
  });

  it('preserves local hue when selecting achromatic colors (#FFFFFF, #000000, #808080)', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    const { rerender } = render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={vi.fn()}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );

    const hueSlider = screen.getByRole('slider', { name: 'Matiz' });
    expect(hueSlider).toHaveAttribute('aria-valuenow', '240');

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(hexInput);
    await user.type(hexInput, '#FFFFFF');
    rerender(
      <ColorPicker
        selectedHex="#FFFFFF"
        onPreview={vi.fn()}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );
    expect(hueSlider).toHaveAttribute('aria-valuenow', '240');

    await user.clear(hexInput);
    await user.type(hexInput, '#000000');
    rerender(
      <ColorPicker
        selectedHex="#000000"
        onPreview={vi.fn()}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );
    expect(hueSlider).toHaveAttribute('aria-valuenow', '240');
  });

  it('keeps HueSlider thumb at 360 (100%) on right edge instead of wrapping to 0', () => {
    const onPreview = vi.fn();
    const onCommit = vi.fn();

    const { rerender } = render(
      <ColorPicker
        selectedHex="#0000FF"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );

    const hueSlider = screen.getByRole('slider', { name: 'Matiz' });
    mockElementRect(hueSlider, 200, 14);

    fireEvent.pointerDown(hueSlider, { clientX: 200, clientY: 7, pointerId: 1, isPrimary: true });
    expect(hueSlider).toHaveAttribute('aria-valuenow', '360');

    fireEvent.pointerUp(hueSlider, { clientX: 200, clientY: 7, pointerId: 1, isPrimary: true });
    expect(onCommit).toHaveBeenCalledWith('#FF0000');

    rerender(
      <ColorPicker
        selectedHex="#FF0000"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );
    expect(hueSlider).toHaveAttribute('aria-valuenow', '360');
  });
});

describe('ColorPicker keyboard debouncing', () => {
  it('coalesces rapid keyboard arrow presses into a single debounced commit and flushes on blur', () => {
    vi.useFakeTimers();
    const onPreview = vi.fn();
    const onCommit = vi.fn();

    render(
      <ColorPicker
        selectedHex="#9751F2"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );

    const hueSlider = screen.getByRole('slider', { name: 'Matiz' });
    hueSlider.focus();
    fireEvent.keyDown(hueSlider, { key: 'ArrowRight' });
    fireEvent.keyDown(hueSlider, { key: 'ArrowRight' });
    fireEvent.keyDown(hueSlider, { key: 'ArrowRight' });

    expect(onPreview).toHaveBeenCalledTimes(3);
    expect(onCommit).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(onCommit).toHaveBeenCalledOnce();

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    spectrum.focus();
    fireEvent.keyDown(spectrum, { key: 'ArrowLeft' });
    expect(onCommit).toHaveBeenCalledOnce();

    fireEvent.blur(spectrum);
    expect(onCommit).toHaveBeenCalledTimes(2);
  });
});

describe('ColorPicker HEX and RGB inputs', () => {
  it('handles lowercase, missing #, pasted whitespace, partial/invalid HEX, and restores on blur', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();

    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={vi.fn()}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');

    // Invalid partial input does not commit and restores on blur
    await user.clear(hexInput);
    await user.type(hexInput, '#12Z');
    expect(onCommit).not.toHaveBeenCalled();
    await user.tab();
    expect(hexInput).toHaveValue('#000077');

    // Lowercase without # commits normalized uppercase
    await user.clear(hexInput);
    await user.type(hexInput, '0f766e');
    expect(onCommit).toHaveBeenLastCalledWith('#0F766E');

    // Pasting with surrounding spaces is not truncated before trimming
    await user.clear(hexInput);
    await user.paste('  #b91c1c  ');
    expect(onCommit).toHaveBeenLastCalledWith('#B91C1C');
  });

  it('allows clearing RGB field without forcing 0, previews on keystrokes, and commits once on blur/Enter', async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    const onCommit = vi.fn();
    const onCancelPreview = vi.fn();

    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={onPreview}
        onCommit={onCommit}
        onCancelPreview={onCancelPreview}
      />,
    );

    const redInput = screen.getByLabelText('Vermelho (R)');
    await user.clear(redInput);
    expect(redInput).toHaveValue('');
    expect(onCommit).not.toHaveBeenCalled();

    // Typing "255" previews per keystroke without spamming onCommit
    await user.type(redInput, '255');
    expect(onPreview).toHaveBeenCalledTimes(3);
    expect(onCommit).not.toHaveBeenCalled();

    // Pressing Enter commits once
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenCalledOnce();
    expect(onCommit).toHaveBeenCalledWith('#FF0077');

    // Blurring after Enter does not duplicate commit
    await user.tab();
    expect(onCommit).toHaveBeenCalledOnce();

    // Clamps values above 255 and negative values cleanly, ignores non-numeric chars
    const greenInput = screen.getByLabelText('Verde (G)');
    await user.clear(greenInput);
    await user.type(greenInput, '30a0');
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith('#00FF77');

    const blueInput = screen.getByLabelText('Azul (B)');
    await user.clear(blueInput);
    await user.type(blueInput, '-25');
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith('#000000');

    // Empty RGB field on blur restores previous valid value and cancels preview
    await user.clear(blueInput);
    expect(blueInput).toHaveValue('');
    await user.tab();
    expect(blueInput).toHaveValue('119');
    expect(onCancelPreview).toHaveBeenCalled();
  });
});

describe('EyedropperButton and ColorSwatchGrid', () => {
  it('renders static color swatch without eyedropper button when EyeDropper API is unavailable', () => {
    render(
      <ColorPicker
        selectedHex="#000077"
        onPreview={vi.fn()}
        onCommit={vi.fn()}
        onCancelPreview={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Selecionar cor da tela' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Cor atual: #000077' })).toBeInTheDocument();
  });

  it('commits picked color and silences AbortError when EyeDropper is supported', async () => {
    const user = userEvent.setup();
    const openMock = vi
      .fn()
      .mockResolvedValueOnce({ sRGBHex: '#166534' })
      .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));

    (window as Window & { EyeDropper?: EyeDropperMock }).EyeDropper = class {
      open = openMock;
    };

    const onCommit = vi.fn();
    render(
      <ColorPicker
        selectedHex="#FFFFFF"
        onPreview={vi.fn()}
        onCommit={onCommit}
        onCancelPreview={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Selecionar cor da tela' });
    expect(button).toHaveStyle({ color: 'rgb(15, 23, 42)' });

    await user.click(button);
    expect(onCommit).toHaveBeenCalledWith('#166534');

    await user.click(button);
    expect(onCommit).toHaveBeenCalledOnce();
  });

  it('matches lowercase selectedHex against preset swatches case-insensitively', () => {
    render(<ColorSwatchGrid selectedHex="#0f766e" onSelect={vi.fn()} />);

    expect(screen.getByRole('radio', { name: 'Verde Petróleo' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText('Verde Petróleo')).toBeInTheDocument();
  });

  it('keeps constant aria-label on the favorite toggle button across pressed states', async () => {
    const user = userEvent.setup();
    const onToggleFavorite = vi.fn();

    const { rerender } = render(
      <ColorPicker
        selectedHex="#0F766E"
        favoriteColors={[]}
        onPreview={vi.fn()}
        onCommit={vi.fn()}
        onCancelPreview={vi.fn()}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    const toggleButton = screen.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    expect(toggleButton).toHaveAttribute('aria-pressed', 'false');
    expect(toggleButton).toHaveAttribute('title', 'Favoritar cor atual');

    await user.click(toggleButton);
    expect(onToggleFavorite).toHaveBeenCalledWith('#0F766E');

    rerender(
      <ColorPicker
        selectedHex="#0F766E"
        favoriteColors={['#0F766E']}
        onPreview={vi.fn()}
        onCommit={vi.fn()}
        onCancelPreview={vi.fn()}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    const pressedButton = screen.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    expect(pressedButton).toHaveAttribute('aria-pressed', 'true');
    expect(pressedButton).toHaveAttribute('title', 'Remover dos favoritos');
    expect(screen.queryByRole('button', { name: /desfavoritar/i })).not.toBeInTheDocument();
  });
});

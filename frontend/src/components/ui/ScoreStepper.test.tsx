import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ScoreStepper } from './ScoreStepper';

const setup = (props: Partial<React.ComponentProps<typeof ScoreStepper>> = {}) => {
  const onChange = vi.fn();
  render(<ScoreStepper value={7} onChange={onChange} label="Autonomia" {...props} />);
  return {
    onChange,
    user: userEvent.setup(),
    input: screen.getByRole('textbox', { name: 'Nota de Autonomia' }),
    up: screen.getByRole('button', { name: 'Aumentar nota de Autonomia' }),
    down: screen.getByRole('button', { name: 'Diminuir nota de Autonomia' }),
  };
};

describe('ScoreStepper', () => {
  it('shows the current score', () => {
    const { input } = setup({ value: 7.5 });

    expect(input).toHaveValue('7,5');
  });

  it('raises the score by one step', async () => {
    const { user, up, onChange } = setup();

    await user.click(up);

    expect(onChange.mock.calls).toEqual([[8]]);
  });

  it('lowers the score by one step', async () => {
    const { user, down, onChange } = setup();

    await user.click(down);

    expect(onChange.mock.calls).toEqual([[6]]);
  });

  it('honours a custom step', async () => {
    const { user, up, onChange } = setup({ step: 0.5 });

    await user.click(up);

    expect(onChange.mock.calls).toEqual([[7.5]]);
  });

  it('never goes above the maximum', async () => {
    const { user, up, onChange } = setup({ value: 9.8, step: 1 });

    await user.click(up);

    expect(onChange.mock.calls).toEqual([[10]]);
  });

  it('never goes below the minimum', async () => {
    const { user, down, onChange } = setup({ value: 0.4 });

    await user.click(down);

    expect(onChange.mock.calls).toEqual([[0]]);
  });

  it('disables the increase button at the maximum', () => {
    const { up } = setup({ value: 10 });

    expect(up).toBeDisabled();
  });

  it('disables the decrease button at the minimum', () => {
    const { down } = setup({ value: 0 });

    expect(down).toBeDisabled();
  });

  it('respects custom bounds', () => {
    const { up, down } = setup({ value: 5, min: 5, max: 5 });

    expect([up, down].map((button) => button.hasAttribute('disabled'))).toEqual([true, true]);
  });

  it('disables every control when disabled', () => {
    const { input, up, down } = setup({ disabled: true });

    expect([input, up, down].map((control) => control.hasAttribute('disabled'))).toEqual([
      true,
      true,
      true,
    ]);
  });

  describe('typing a score', () => {
    it('emits each valid value while typing', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '8,5');

      expect(onChange.mock.calls).toEqual([[8], [8], [8.5]]);
    });

    it('accepts a dot as the decimal separator', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '6.5');

      expect(onChange.mock.calls.at(-1)).toEqual([6.5]);
    });

    it('ignores characters that are not part of a score', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, 'a');

      expect(onChange).not.toHaveBeenCalled();
    });

    it('does not emit a value above the maximum while typing', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '11');

      expect(onChange.mock.calls).toEqual([[1]]);
    });

    it('limits the typed score to the maximum on blur', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '15');
      await user.tab();

      expect(onChange.mock.calls.at(-1)).toEqual([10]);
    });

    it('falls back to the minimum when the field is left empty', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.tab();

      expect(onChange.mock.calls).toEqual([[0]]);
    });

    it('keeps the typed value on blur when it is valid', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '4,5');
      await user.tab();

      expect(onChange.mock.calls.at(-1)).toEqual([4.5]);
    });
  });
});

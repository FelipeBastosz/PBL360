import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CriterionStepper } from './CriterionStepper';

const criterion = { id: 'criterion-1', nome: 'Autonomia', peso: 2.5 };

const setup = (
  props: Partial<React.ComponentProps<typeof CriterionStepper>> = {},
  maxScore?: number,
) => {
  const onChange = vi.fn();
  render(
    <CriterionStepper
      criterion={{ ...criterion, notaMaxima: maxScore }}
      score={7}
      disabled={false}
      onChange={onChange}
      {...props}
    />,
  );
  return {
    onChange,
    user: userEvent.setup(),
    input: screen.getByRole('textbox', { name: 'Nota de Autonomia' }),
    up: screen.getByRole('button', { name: '+' }),
    down: screen.getByRole('button', { name: '−' }),
  };
};

describe('CriterionStepper', () => {
  it('shows the criterion name and weight', () => {
    setup();

    expect(screen.getByRole('group', { name: 'Autonomia' })).toHaveTextContent('Peso 2,5');
  });

  it('shows a custom subtitle instead of the weight', () => {
    setup({ subtitle: 'Peso 40%' });

    expect(screen.getByRole('group', { name: 'Autonomia' })).toHaveTextContent('Peso 40%');
  });

  it('shows the current score', () => {
    const { input } = setup({ score: 7.5 });

    expect(input).toHaveValue('7,5');
  });

  it('raises the score by one', async () => {
    const { user, up, onChange } = setup();

    await user.click(up);

    expect(onChange.mock.calls).toEqual([['criterion-1', 8]]);
  });

  it('lowers the score by one', async () => {
    const { user, down, onChange } = setup();

    await user.click(down);

    expect(onChange.mock.calls).toEqual([['criterion-1', 6]]);
  });

  it('never goes above the maximum of the criterion', async () => {
    const { user, up, onChange } = setup({ score: 4.5 }, 5);

    await user.click(up);

    expect(onChange.mock.calls).toEqual([['criterion-1', 5]]);
  });

  it('never goes below zero', async () => {
    const { user, down, onChange } = setup({ score: 0.5 });

    await user.click(down);

    expect(onChange.mock.calls).toEqual([['criterion-1', 0]]);
  });

  it('disables the increase button at the maximum', () => {
    const { up } = setup({ score: 5 }, 5);

    expect(up).toBeDisabled();
  });

  it('disables the decrease button at zero', () => {
    const { down } = setup({ score: 0 });

    expect(down).toBeDisabled();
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
    it('emits the valid scores while typing', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '8');

      expect(onChange.mock.calls).toEqual([['criterion-1', 8]]);
    });

    it('does not emit a score above the maximum while typing', async () => {
      const { user, input, onChange } = setup({}, 5);

      await user.click(input);
      await user.clear(input);
      await user.type(input, '9');

      expect(onChange).not.toHaveBeenCalled();
    });

    it('limits the typed score to the maximum on blur', async () => {
      const { user, input, onChange } = setup({}, 5);

      await user.click(input);
      await user.clear(input);
      await user.type(input, '9');
      await user.tab();

      expect(onChange.mock.calls).toEqual([['criterion-1', 5]]);
    });

    it('keeps the score when the typed text is not a number', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, 'x');
      await user.tab();

      expect(onChange).not.toHaveBeenCalled();
    });

    it('commits the typed score when pressing Enter', async () => {
      const { user, input, onChange } = setup();

      await user.click(input);
      await user.clear(input);
      await user.type(input, '4,5{Enter}');

      expect(onChange.mock.calls.at(-1)).toEqual(['criterion-1', 4.5]);
    });

    it('ignores other keys', async () => {
      const { user, input } = setup();

      await user.click(input);
      await user.keyboard('{Escape}');

      expect(input).toHaveFocus();
    });
  });
});

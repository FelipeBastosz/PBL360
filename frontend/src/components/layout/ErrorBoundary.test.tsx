import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Crash(): never {
  throw new Error('boom');
}

describe('ErrorBoundary', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'location', { value: originalLocation, writable: true });
  });

  it('renders its children while nothing fails', () => {
    render(
      <ErrorBoundary>
        <p>conteúdo da página</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText('conteúdo da página')).toBeInTheDocument();
  });

  it('shows the fallback instead of the failing children', () => {
    render(
      <ErrorBoundary>
        <Crash />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado');
  });

  it('reports the error to the onError callback', () => {
    const onError = vi.fn();

    render(
      <ErrorBoundary onError={onError}>
        <Crash />
      </ErrorBoundary>,
    );

    expect(onError.mock.calls).toEqual([
      [expect.objectContaining({ message: 'boom' }), expect.anything()],
    ]);
  });

  it('renders the fallback without an onError callback', () => {
    render(
      <ErrorBoundary>
        <Crash />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('button', { name: 'Recarregar página' })).toBeInTheDocument();
  });

  it('reloads the page from the fallback button', async () => {
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { ...originalLocation, reload },
      writable: true,
    });

    render(
      <ErrorBoundary>
        <Crash />
      </ErrorBoundary>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'Recarregar página' }));

    expect(reload).toHaveBeenCalledTimes(1);
  });
});

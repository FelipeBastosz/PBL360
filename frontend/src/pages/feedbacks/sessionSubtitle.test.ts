import { describe, expect, it } from 'vitest';
import { sessionSubtitle } from './sessionSubtitle';

describe('sessionSubtitle', () => {
  it('joins the session title and its short date', () => {
    expect(sessionSubtitle('Sessão 1', '22-11-2026')).toBe('Sessão 1 · 22 nov');
  });

  it('keeps whichever part is available', () => {
    expect(sessionSubtitle('Sessão 2', null)).toBe('Sessão 2');
    expect(sessionSubtitle(null, '06-12-2026')).toBe('6 dez');
  });

  it('returns undefined when the session is unknown', () => {
    expect(sessionSubtitle(undefined, undefined)).toBeUndefined();
  });
});

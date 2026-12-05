import { validate } from 'class-validator';
import { SaveSessionGeneralEvaluationDto } from './save-session-general-evaluation.dto';

describe('SaveSessionGeneralEvaluationDto', () => {
  const createDto = (texto?: unknown): SaveSessionGeneralEvaluationDto =>
    Object.assign(new SaveSessionGeneralEvaluationDto(), { texto });

  it.each([null, 123, undefined])('rejects invalid text: %s', async (texto) => {
    const dto = createDto(texto);

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects text longer than 2000 characters', async () => {
    await expect(validate(createDto('x'.repeat(2001)))).resolves.not.toHaveLength(0);
  });

  it.each([
    ['empty text', ''],
    ['whitespace-only text', '   '],
    ['regular text', 'Relato válido.'],
    ['text of exactly 2000 characters', 'x'.repeat(2000)],
  ])('accepts %s', async (_label, text) => {
    await expect(validate(createDto(text))).resolves.toHaveLength(0);
  });
});

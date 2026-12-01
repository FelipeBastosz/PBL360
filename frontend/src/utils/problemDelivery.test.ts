import { describe, expect, it } from 'vitest';
import type { ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';
import {
  groupStudentsByDelivery,
  MAX_DELIVERY_URL_LENGTH,
  validateDeliveryUrl,
} from './problemDelivery';

const student = (id: string, nome: string): RoomStudent => ({
  id,
  nome,
  email: `${id}@discente.uefs.br`,
  matricula: null,
  dataEntrada: '2026-11-01T10:00:00.000Z',
});

const delivery = (id: string, authorId: string, nome: string): ProblemDelivery => ({
  id,
  url: `https://drive.google.com/drive/folders/${id}`,
  enviadoPor: { id: authorId, nome },
  enviadoEm: '2026-11-20T10:00:00.000Z',
});

describe('validateDeliveryUrl', () => {
  it('accepts Google Drive and GitHub HTTPS links, ignoring surrounding spaces', () => {
    expect(validateDeliveryUrl('https://drive.google.com/drive/folders/abc')).toBeUndefined();
    expect(validateDeliveryUrl('  https://github.com/uefs/entrega  ')).toBeUndefined();
  });

  it('asks for the link when it is empty', () => {
    expect(validateDeliveryUrl('   ')).toBe('Informe o link da entrega.');
  });

  it('rejects links that are not HTTPS or are malformed', () => {
    const message =
      'Use um link HTTPS válido, como uma pasta do Google Drive ou um repositório do GitHub.';
    expect(validateDeliveryUrl('http://drive.google.com/abc')).toBe(message);
    expect(validateDeliveryUrl('drive.google.com/abc')).toBe(message);
    expect(validateDeliveryUrl('https://drive.google.com/minha pasta')).toBe(message);
  });

  it('rejects links longer than the API limit', () => {
    const longUrl = `https://drive.google.com/${'a'.repeat(MAX_DELIVERY_URL_LENGTH)}`;
    expect(validateDeliveryUrl(longUrl)).toBe('O link deve ter no máximo 2048 caracteres.');
  });
});

describe('groupStudentsByDelivery', () => {
  const ana = student('s1', 'Ana Souza');
  const bruno = student('s2', 'Bruno Lima');
  const carla = student('s3', 'Carla Dias');

  it('marks as delivered only the students who are authors of a delivery', () => {
    const anaDelivery = delivery('d1', ana.id, ana.nome);

    expect(groupStudentsByDelivery([ana, bruno, carla], [anaDelivery])).toEqual({
      delivered: [{ student: ana, delivery: anaDelivery }],
      pending: [bruno, carla],
    });
  });

  it('keeps every student pending when the problem has no deliveries', () => {
    expect(groupStudentsByDelivery([ana, bruno], [])).toEqual({
      delivered: [],
      pending: [ana, bruno],
    });
  });

  it('ignores deliveries from people who are no longer in the room', () => {
    expect(groupStudentsByDelivery([bruno], [delivery('d1', ana.id, ana.nome)])).toEqual({
      delivered: [],
      pending: [bruno],
    });
  });
});

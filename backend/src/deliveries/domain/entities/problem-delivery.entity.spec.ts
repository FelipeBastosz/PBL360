import { getMetadataArgsStorage } from 'typeorm';
import { Problem } from '@/problems/domain/entities/problem.entity';
import { Room } from '@/rooms/domain/entities/room.entity';
import { resolveRelationType } from '@/shared/testing/typeorm-metadata';
import { User } from '@/users/domain/entities/user.entity';
import { InvalidProblemDeliveryError } from '../errors/invalid-problem-delivery.error';
import { isValidHttpsDeliveryUrl, MAX_DELIVERY_URL_LENGTH } from './delivery-url';
import { ProblemDelivery } from './problem-delivery.entity';

const BASE_PROPS = {
  roomId: '11111111-1111-4111-8111-111111111111',
  problemId: '22222222-2222-4222-8222-222222222222',
  submittedBy: '33333333-3333-4333-8333-333333333333',
};

describe('ProblemDelivery entity', () => {
  it('accepts a valid Google Drive HTTPS folder link', () => {
    const url = 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing';
    const delivery = ProblemDelivery.create({ ...BASE_PROPS, url });

    expect(delivery.url).toBe(url);
    expect(delivery.roomId).toBe(BASE_PROPS.roomId);
    expect(delivery.problemId).toBe(BASE_PROPS.problemId);
    expect(delivery.submittedBy).toBe(BASE_PROPS.submittedBy);
  });

  it('accepts a valid GitHub repository HTTPS link and trims surrounding whitespace', () => {
    const delivery = ProblemDelivery.create({
      ...BASE_PROPS,
      url: '  HTTPS://github.com/uefs/pbl360-entrega  ',
    });

    expect(delivery.url).toBe('https://github.com/uefs/pbl360-entrega');
  });

  it('accepts a valid HTTPS link with @ in the path', () => {
    const url = 'https://medium.com/@equipe-pbl/entrega-problema-1';
    const delivery = ProblemDelivery.create({ ...BASE_PROPS, url });

    expect(delivery.url).toBe(url);
  });

  it.each([
    '',
    '   ',
    'http://github.com/uefs/pbl360',
    'ftp://files.example.com/archive.zip',
    'javascript:alert(1)',
    'drive.google.com/drive/folders/123',
    'https://',
    'https://localhost',
    'https://invalid-host',
    'https://example.com/with space',
    'https://user:senha@github.com/uefs/pbl360',
    'https://user@github.com/uefs/pbl360',
    'https://:@github.com/uefs/pbl360',
    'https://10.0.0.1/admin',
    'https://127.0.0.1/entrega',
    'https://2130706433/entrega',
    'https://[::1]/admin',
    'https://[2001:db8::1]/entrega',
    `https://example.com/${'a'.repeat(MAX_DELIVERY_URL_LENGTH)}`,
  ])('rejects invalid or non-HTTPS URL: %s', (url) => {
    expect(isValidHttpsDeliveryUrl(url)).toBe(false);
    expect(() => ProblemDelivery.create({ ...BASE_PROPS, url })).toThrow(
      InvalidProblemDeliveryError,
    );
  });

  it('rejects non-string values in URL predicate', () => {
    expect(isValidHttpsDeliveryUrl(null)).toBe(false);
    expect(isValidHttpsDeliveryUrl(undefined)).toBe(false);
    expect(isValidHttpsDeliveryUrl(123)).toBe(false);
  });

  it('rejects missing roomId, problemId, or submittedBy', () => {
    const validUrl = 'https://github.com/uefs/pbl360';

    expect(() => ProblemDelivery.create({ ...BASE_PROPS, roomId: '  ', url: validUrl })).toThrow(
      InvalidProblemDeliveryError,
    );
    expect(() => ProblemDelivery.create({ ...BASE_PROPS, problemId: '', url: validUrl })).toThrow(
      InvalidProblemDeliveryError,
    );
    expect(() => ProblemDelivery.create({ ...BASE_PROPS, submittedBy: '', url: validUrl })).toThrow(
      InvalidProblemDeliveryError,
    );
  });

  it('resolves its TypeORM relation targets', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === ProblemDelivery)
      .map(resolveRelationType);

    expect(targets).toEqual([Room, Problem, User]);
  });
});

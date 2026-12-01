import { toObservationResponse, toStudentObservationsResponse } from './observation.mapper';

import { stub } from '@/shared/testing/stub';
describe('observation mappers', () => {
  it('maps observation tags and aggregates student observations', () => {
    const createdAt = new Date('2025-04-01T00:00:00Z');
    const observation = stub({
      id: 'o1',
      tags: [{ id: 'tag1', name: 'Colaboração' }],
      text: 'Contribuiu',
      createdAt,
    });
    expect(toObservationResponse(observation)).toEqual({
      id: 'o1',
      marcacoes: [{ id: 'tag1', nome: 'Colaboração' }],
      texto: 'Contribuiu',
      criadaEm: createdAt,
    });
    expect(
      toStudentObservationsResponse({
        observations: [observation],
        tagCounts: { tag1: 1 },
      }),
    ).toEqual({
      observacoes: [
        {
          id: 'o1',
          marcacoes: [{ id: 'tag1', nome: 'Colaboração' }],
          texto: 'Contribuiu',
          criadaEm: createdAt,
        },
      ],
      contagem: { tag1: 1 },
    });
  });
});

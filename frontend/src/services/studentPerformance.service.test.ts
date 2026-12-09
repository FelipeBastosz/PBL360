import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { studentPerformanceService } from './studentPerformance.service';

const originalAdapter = api.defaults.adapter;

function respondWith(data: unknown) {
  const adapter = vi.fn<AxiosAdapter>(
    async (config) => ({ status: 200, data, statusText: '', headers: {}, config }) as AxiosResponse,
  );
  api.defaults.adapter = adapter;
  return adapter;
}

function sentRequest(adapter: ReturnType<typeof respondWith>): InternalAxiosRequestConfig {
  return adapter.mock.calls[0][0];
}

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe('studentPerformanceService', () => {
  it('returns the performance sent by the API', async () => {
    respondWith({ sessoes: [] });

    await expect(studentPerformanceService.get('room-1', 'student-1')).resolves.toEqual({
      sessoes: [],
    });
  });

  it('requests the performance of the student in the room', async () => {
    const adapter = respondWith({});

    await studentPerformanceService.get('room-1', 'student-1');

    expect(sentRequest(adapter)).toMatchObject({
      method: 'get',
      url: '/salas/room-1/alunos/student-1/desempenho',
    });
  });

  it('filters the performance by problem when one is given', async () => {
    const adapter = respondWith({});

    await studentPerformanceService.get('room-1', 'student-1', 'problem-1');

    expect(sentRequest(adapter).params).toEqual({ problemaId: 'problem-1' });
  });

  it('asks for every problem when the problem is null', async () => {
    const adapter = respondWith({});

    await studentPerformanceService.get('room-1', 'student-1', null);

    expect(sentRequest(adapter).params).toBeUndefined();
  });
});

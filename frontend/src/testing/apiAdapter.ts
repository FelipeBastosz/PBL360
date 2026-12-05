import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { vi } from 'vitest';
import { api } from '@/services/api';

const originalAdapter = api.defaults.adapter;

export function mockApi(data: unknown = {}) {
  const adapter = vi.fn<AxiosAdapter>(
    async (config) => ({ status: 200, data, statusText: '', headers: {}, config }) as AxiosResponse,
  );
  api.defaults.adapter = adapter;
  return adapter;
}

export function restoreApi(): void {
  api.defaults.adapter = originalAdapter;
}

export function lastRequest(adapter: ReturnType<typeof mockApi>): InternalAxiosRequestConfig {
  return adapter.mock.calls[adapter.mock.calls.length - 1]![0];
}

export function bodyOf(request: InternalAxiosRequestConfig): unknown {
  return typeof request.data === 'string' ? JSON.parse(request.data) : request.data;
}

export function describeRequest(request: InternalAxiosRequestConfig) {
  return {
    method: request.method,
    url: request.url,
    body: bodyOf(request),
    params: request.params as unknown,
  };
}

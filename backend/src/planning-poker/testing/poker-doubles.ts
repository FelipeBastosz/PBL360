import type { DataSource, EntityManager } from 'typeorm';
import type { Socket } from 'socket.io';

export const stubOf = <T>(methods: Partial<jest.Mocked<T>>): jest.Mocked<T> =>
  methods as jest.Mocked<T>;

export interface QueryDouble {
  query: jest.Mock;
}

export const asDataSource = (
  double: Partial<{ query: jest.Mock; transaction: jest.Mock; manager: QueryDouble }>,
): DataSource => double as unknown as DataSource;

export const transactionOver = (manager: QueryDouble): jest.Mock =>
  jest.fn((work: (tx: EntityManager) => Promise<unknown>) =>
    work(manager as unknown as EntityManager),
  );

export interface SocketDouble {
  handshake: { auth: Record<string, unknown> };
  join: jest.Mock;
  emit: jest.Mock;
  disconnect: jest.Mock;
  socket: Socket;
}

export const socketDouble = (auth: Record<string, unknown> = {}): SocketDouble => {
  const double = {
    handshake: { auth },
    join: jest.fn(),
    emit: jest.fn(),
    disconnect: jest.fn(),
  };
  return { ...double, socket: double as unknown as Socket };
};

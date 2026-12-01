import type { DataSource, EntityManager } from 'typeorm';
import { stub } from './stub';

type Params = unknown[] | undefined;
type Reply = unknown;
export type SqlMatcher = string | ((sql: string) => boolean);
export type SqlRoute = readonly [matcher: SqlMatcher, reply: Reply];

const matches = (matcher: SqlMatcher, sql: string): boolean =>
  typeof matcher === 'string' ? sql.includes(matcher) : matcher(sql);

export const routedManager = (routes: readonly SqlRoute[] = [], fallback: Reply = []) => {
  const query = jest.fn((sql: string, params?: Params) => {
    const match = routes.find(([matcher]) => matches(matcher, sql));
    const reply = match ? match[1] : fallback;
    const resolved =
      typeof reply === 'function'
        ? (reply as (s: string, p: Params) => unknown)(sql, params)
        : reply;
    return Promise.resolve(resolved);
  });
  return { query };
};

export const dataSourceOf = (manager: { query: unknown }): DataSource =>
  stub<DataSource>({
    transaction: (
      first: unknown,
      second?: (transactionManager: EntityManager) => Promise<unknown>,
    ) => {
      const work = (typeof first === 'function' ? first : second) as (
        transactionManager: EntityManager,
      ) => Promise<unknown>;
      return work(stub<EntityManager>(manager));
    },
  });

export const entityManagerOf = (transactionManager: { query: unknown }): EntityManager =>
  stub<EntityManager>(dataSourceOf(transactionManager));

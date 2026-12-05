export type QueryRows = (params: unknown[]) => unknown[];

export type SqlRoute = readonly [fragment: string, rows: QueryRows];

interface RecordedQuery {
  mock: { calls: ReadonlyArray<readonly unknown[]> };
}

export const rows =
  (...result: unknown[]): QueryRows =>
  () =>
    result;

export function routeQuery(routes: readonly SqlRoute[]) {
  return (sql: string, params: unknown[] = []): Promise<unknown[]> => {
    const route = routes.find(([fragment]) => sql.includes(fragment));
    return Promise.resolve(route?.[1](params) ?? []);
  };
}

export function queryParams(query: RecordedQuery, fragment: string): unknown[] {
  return query.mock.calls
    .filter(([sql]) => String(sql).includes(fragment))
    .map(([, params]) => params);
}

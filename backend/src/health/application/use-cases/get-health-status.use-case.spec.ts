import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { GetHealthStatusUseCase } from './get-health-status.use-case';

describe('GetHealthStatusUseCase', () => {
  let useCase: GetHealthStatusUseCase;
  let dataSourceMock: { query: jest.Mock };

  beforeEach(() => {
    dataSourceMock = {
      query: jest.fn(),
    };
    useCase = new GetHealthStatusUseCase(dataSourceMock as unknown as DataSource);
  });

  it('returns ok status when database query succeeds', async () => {
    dataSourceMock.query.mockResolvedValueOnce([{ '?column?': 1 }]);

    const result = await useCase.execute();

    expect(dataSourceMock.query).toHaveBeenCalledWith('SELECT 1;');
    expect(result).toMatchObject({
      status: 'ok',
      banco: 'ok',
    });
    expect(typeof result.versao).toBe('string');
  });

  describe('without a package version', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
      delete process.env.npm_package_version;
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('uses the default version when the package version is not available', async () => {
      await jest.isolateModulesAsync(async () => {
        const { GetHealthStatusUseCase: IsolatedUseCase } =
          await import('./get-health-status.use-case');
        const isolated = new IsolatedUseCase({
          query: jest.fn().mockResolvedValue([]),
        } as Pick<DataSource, 'query'> as unknown as DataSource);

        await expect(isolated.execute()).resolves.toMatchObject({ versao: '0.1.0' });
      });
    });
  });

  it('throws ServiceUnavailableException when database query fails', async () => {
    dataSourceMock.query.mockRejectedValueOnce(new Error('Connection lost'));

    await expect(useCase.execute()).rejects.toThrow(ServiceUnavailableException);
  });

  it('answers 503 with the unavailable database status', async () => {
    dataSourceMock.query.mockRejectedValueOnce(new Error('Connection lost'));

    const error = (await useCase
      .execute()
      .catch((caught: unknown) => caught)) as ServiceUnavailableException;

    expect(error.getStatus()).toBe(503);
    expect(error.getResponse()).toMatchObject({
      status: 'erro',
      banco: 'indisponivel',
    });
  });
});

import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DomainExceptionFilter } from '@/shared/filters/domain-exception.filter';
import { CorsIoAdapter } from '@/shared/realtime/cors-io.adapter';
import { setupSwagger } from './swagger.config';
import { configureApp } from './app.setup';

jest.mock('helmet', () => jest.fn(() => 'helmet-middleware'));
jest.mock('@/shared/realtime/cors-io.adapter', () => ({
  CorsIoAdapter: class MockCorsIoAdapter {},
}));
jest.mock('./swagger.config', () => ({ setupSwagger: jest.fn() }));

type HealthMiddleware = (req: { url?: string }, response: unknown, next: () => void) => void;

describe('configureApp', () => {
  const createApp = (environment: string, apiPrefix?: string, trustProxy?: boolean) => {
    const values: Record<string, unknown> = {
      'app.apiPrefix': apiPrefix,
      'app.trustProxy': trustProxy,
      'app.corsOrigin': ['https://pbl360.example.test'],
      'app.env': environment,
    };
    const config = {
      get: jest.fn((key: string) => values[key]),
      getOrThrow: jest.fn((key: string) => values[key]),
    };
    const app = {
      get: jest.fn().mockReturnValue(config),
      set: jest.fn(),
      use: jest.fn(),
      setGlobalPrefix: jest.fn(),
      enableCors: jest.fn(),
      useWebSocketAdapter: jest.fn(),
      useGlobalPipes: jest.fn(),
      useGlobalFilters: jest.fn(),
    };
    configureApp(app as unknown as NestExpressApplication);
    return { app, config };
  };

  const healthMiddlewareOf = (app: ReturnType<typeof createApp>['app']) =>
    (app.use.mock.calls[1] as unknown[])[0] as HealthMiddleware;

  beforeEach(() => jest.clearAllMocks());

  describe('configuration source', () => {
    it('resolves the configuration service from the app', () => {
      const { app } = createApp('development', 'v1', true);

      expect(app.get.mock.calls).toEqual([[ConfigService]]);
    });

    it('requires the CORS origins once per transport', () => {
      const { config } = createApp('development', 'v1', true);

      expect(config.getOrThrow.mock.calls).toEqual([['app.corsOrigin'], ['app.corsOrigin']]);
    });
  });

  describe('configured values', () => {
    it('trusts the proxy setting from configuration', () => {
      const { app } = createApp('development', 'v1', true);

      expect(app.set.mock.calls).toEqual([['trust proxy', true]]);
    });

    it('prefixes routes with the configured API prefix', () => {
      const { app } = createApp('development', 'v1', true);

      expect(app.setGlobalPrefix.mock.calls).toEqual([['v1']]);
    });

    it('enables CORS for the configured origins', () => {
      const { app } = createApp('development', 'v1');

      expect(app.enableCors.mock.calls).toEqual([[{ origin: ['https://pbl360.example.test'] }]]);
    });

    it('installs the helmet middleware first', () => {
      const { app } = createApp('development', 'v1');

      expect(app.use.mock.calls[0]).toEqual(['helmet-middleware']);
    });
  });

  describe('global infrastructure', () => {
    it('uses the CORS-aware websocket adapter', () => {
      const { app } = createApp('development', 'v1');

      expect(app.useWebSocketAdapter.mock.calls).toEqual([[expect.any(CorsIoAdapter)]]);
    });

    it('registers a single global validation pipe', () => {
      const { app } = createApp('development', 'v1');

      expect(app.useGlobalPipes.mock.calls).toEqual([[expect.any(ValidationPipe)]]);
    });

    it('registers the domain exception filter globally', () => {
      const { app } = createApp('development', 'v1');

      expect(app.useGlobalFilters.mock.calls).toEqual([[expect.any(DomainExceptionFilter)]]);
    });
  });

  describe('health rewrite', () => {
    it('rewrites the health check path with the configured API prefix', () => {
      const { app } = createApp('development', 'v1');
      const healthRequest = { url: '/saude' };

      healthMiddlewareOf(app)(healthRequest, {}, jest.fn());

      expect(healthRequest.url).toBe('/v1/saude');
    });

    it('continues the request chain after rewriting', () => {
      const { app } = createApp('development', 'v1');
      const next = jest.fn();

      healthMiddlewareOf(app)({ url: '/saude' }, {}, next);

      expect(next.mock.calls).toEqual([[]]);
    });

    it('leaves other paths unchanged', () => {
      const { app } = createApp('development', 'v1');
      const otherRequest = { url: '/outro' };

      healthMiddlewareOf(app)(otherRequest, {}, jest.fn());

      expect(otherRequest.url).toBe('/outro');
    });
  });

  describe('environment defaults', () => {
    it('sets up Swagger in development', () => {
      const { app } = createApp('development', 'v1');

      expect(jest.mocked(setupSwagger).mock.calls).toEqual([[app, 'v1/docs']]);
    });

    it('does not trust proxies by default', () => {
      const { app } = createApp('production');

      expect(app.set.mock.calls).toEqual([['trust proxy', false]]);
    });

    it('falls back to the api prefix by default', () => {
      const { app } = createApp('production');

      expect(app.setGlobalPrefix.mock.calls).toEqual([['api']]);
    });

    it('sets up Swagger in production', () => {
      const { app } = createApp('production');

      expect(jest.mocked(setupSwagger).mock.calls).toEqual([[app, 'api/docs']]);
    });
  });
});

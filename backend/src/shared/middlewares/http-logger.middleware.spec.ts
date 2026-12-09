import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { HttpLoggerMiddleware } from './http-logger.middleware';

describe('HttpLoggerMiddleware', () => {
  const aRequest = (): Request =>
    ({ method: 'GET', originalUrl: '/api/alunos', ip: '127.0.0.1' }) as Request;

  const aResponse = (statusCode: number, contentLength?: string): Response => {
    const response = new EventEmitter() as unknown as Response;
    response.statusCode = statusCode;
    response.get = jest.fn().mockReturnValue(contentLength);
    return response;
  };

  const finish = (response: Response): void => {
    (response as unknown as EventEmitter).emit('finish');
  };

  const setup = () => ({
    middleware: new HttpLoggerMiddleware(),
    next: jest.fn(),
    log: jest.spyOn(Logger.prototype, 'log').mockImplementation(),
    warn: jest.spyOn(Logger.prototype, 'warn').mockImplementation(),
    error: jest.spyOn(Logger.prototype, 'error').mockImplementation(),
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lets the request continue to the next handler', () => {
    const { middleware, next } = setup();

    middleware.use(aRequest(), aResponse(200), next);

    expect(next.mock.calls).toEqual([[]]);
  });

  it('logs nothing while the response has not been sent', () => {
    const { middleware, next, log } = setup();

    middleware.use(aRequest(), aResponse(200), next);

    expect(log.mock.calls).toEqual([]);
  });

  it('logs the request summary once the response finishes', () => {
    const { middleware, next, log } = setup();
    const response = aResponse(200, '42');

    middleware.use(aRequest(), response, next);
    finish(response);

    expect(log.mock.calls).toEqual([
      [expect.stringMatching(/^GET \/api\/alunos 200 - \d+\.\d+ms - 42b - 127\.0\.0\.1$/)],
    ]);
  });

  it('reports a response without content-length as an unknown size', () => {
    const { middleware, next, log } = setup();
    const response = aResponse(204);

    middleware.use(aRequest(), response, next);
    finish(response);

    expect(log.mock.calls).toEqual([
      [expect.stringMatching(/^GET \/api\/alunos 204 - \d+\.\d+ms - - - 127\.0\.0\.1$/)],
    ]);
  });

  it('warns when the client got an error back', () => {
    const { middleware, next, log, warn } = setup();
    const response = aResponse(404);

    middleware.use(aRequest(), response, next);
    finish(response);

    expect(warn.mock.calls).toEqual([[expect.stringMatching(/^GET \/api\/alunos 404 - /)]]);
    expect(log.mock.calls).toEqual([]);
  });

  it('raises an error entry when the server failed', () => {
    const { middleware, next, log, error } = setup();
    const response = aResponse(500);

    middleware.use(aRequest(), response, next);
    finish(response);

    expect(error.mock.calls).toEqual([[expect.stringMatching(/^GET \/api\/alunos 500 - /)]]);
    expect(log.mock.calls).toEqual([]);
  });
});

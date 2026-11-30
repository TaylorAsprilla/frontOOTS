import { ErrorHandler } from '@angular/core';
import { CHUNK_RELOAD_COOLDOWN_MS, ChunkReloadErrorHandler, isChunkLoadError } from './chunk-reload-error-handler';

class TestHandler extends ChunkReloadErrorHandler {
  reloads = 0;
  protected override reload(): void {
    this.reloads++;
  }
}

describe('ChunkReloadErrorHandler', () => {
  const chunkError = () => Object.assign(new Error('Loading chunk 7669 failed.\n(error: https://example.test/7669.abc.js)'), { name: 'ChunkLoadError' });
  let handler: TestHandler;
  let base: jasmine.Spy;

  beforeEach(() => {
    sessionStorage.removeItem('oots.chunkReloadAt');
    base = spyOn(ErrorHandler.prototype, 'handleError');
    handler = new TestHandler();
  });

  afterEach(() => sessionStorage.removeItem('oots.chunkReloadAt'));

  it('recognizes chunk load failures, also when wrapped in a rejected promise', () => {
    expect(isChunkLoadError(chunkError())).toBeTrue();
    expect(isChunkLoadError({ rejection: chunkError() })).toBeTrue();
    expect(isChunkLoadError(new Error('Loading chunk vendors-node_modules failed.'))).toBeTrue();
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://example.test/x.js'))).toBeTrue();
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBeFalse();
    expect(isChunkLoadError(null)).toBeFalse();
    expect(isChunkLoadError(undefined)).toBeFalse();
  });

  it('reloads the page once when a chunk of an old version is gone', () => {
    handler.handleError(chunkError());
    expect(handler.reloads).toBe(1);
    expect(base).not.toHaveBeenCalled();
  });

  it('does not reload in a loop if the chunk still fails right after reloading', () => {
    handler.handleError(chunkError());
    handler.handleError(chunkError());
    expect(handler.reloads).toBe(1);
    // La segunda vez se reporta como un error normal
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('reloads again for a later deployment, after the cooldown', () => {
    sessionStorage.setItem('oots.chunkReloadAt', String(Date.now() - CHUNK_RELOAD_COOLDOWN_MS - 1000));
    handler.handleError(chunkError());
    expect(handler.reloads).toBe(1);
  });

  it('leaves every other error to the default handler', () => {
    const error = new Error('boom');
    handler.handleError(error);
    expect(handler.reloads).toBe(0);
    expect(base).toHaveBeenCalledOnceWith(error);
  });
});

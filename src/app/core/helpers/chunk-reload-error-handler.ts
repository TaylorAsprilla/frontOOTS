import { ErrorHandler, Injectable } from '@angular/core';

const RELOAD_KEY = 'oots.chunkReloadAt';
/** No se vuelve a recargar si ya se recargó hace menos de este tiempo (evita un bucle) */
export const CHUNK_RELOAD_COOLDOWN_MS = 60_000;

/** El error es la carga fallida de un trozo (chunk) de la aplicación */
export function isChunkLoadError(error: unknown): boolean {
  // Los errores de promesas no capturadas llegan envueltos en `rejection`
  const candidate = (error as { rejection?: unknown })?.rejection ?? error;
  const name = (candidate as { name?: string })?.name ?? '';
  const message = (candidate as { message?: string })?.message ?? String(candidate ?? '');
  return (
    name === 'ChunkLoadError' ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message)
  );
}

/**
 * Tras cada despliegue los archivos de la versión anterior dejan de existir en
 * el servidor. Una pestaña que seguía abierta con esa versión falla al abrir
 * una pantalla que aún no había cargado ("ChunkLoadError: Loading chunk N
 * failed"). La solución es cargar la versión nueva: se recarga la página una
 * sola vez. El resto de errores sigue el manejo normal de Angular.
 */
@Injectable()
export class ChunkReloadErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    if (isChunkLoadError(error) && this.shouldReload()) {
      // eslint-disable-next-line no-console
      console.warn('[OOTS] Hay una versión nueva de la aplicación; recargando la página.');
      this.reload();
      return;
    }
    super.handleError(error);
  }

  /** true solo si no se recargó por este motivo hace un momento */
  private shouldReload(): boolean {
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
      if (Number.isFinite(last) && Date.now() - last < CHUNK_RELOAD_COOLDOWN_MS) return false;
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      return true;
    } catch {
      // Sin sessionStorage no se puede evitar un bucle: mejor no recargar
      return false;
    }
  }

  protected reload(): void {
    window.location.reload();
  }
}

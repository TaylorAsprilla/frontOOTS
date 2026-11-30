import { Injectable, inject } from '@angular/core';
import { TokenStorageService } from './token-storage.service';

export interface FormDraft<T> {
  savedAt: string;
  value: T;
}

/** Los borradores caducan a las 24 horas */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
const PREFIX = 'oots.draft.';

/**
 * Borradores de formularios largos en el navegador, para no perder lo escrito
 * si se cierra la pestaña o vence la sesión.
 *
 * Contienen datos personales, por eso: se guardan por usuario (solo los ve
 * quien los escribió), caducan a las 24 horas, se borran al guardar el
 * formulario y al cerrar sesión, y nunca salen del navegador.
 */
@Injectable({ providedIn: 'root' })
export class FormDraftService {
  private readonly tokenStorage = inject(TokenStorageService);

  private key(name: string): string | null {
    const userId = this.tokenStorage.getUser()?.id;
    return userId ? `${PREFIX}${userId}.${name}` : null;
  }

  save<T>(name: string, value: T): void {
    const key = this.key(name);
    if (!key) return;
    try {
      const draft: FormDraft<T> = { savedAt: new Date().toISOString(), value };
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Almacenamiento lleno o bloqueado: el formulario sigue funcionando sin borrador
    }
  }

  load<T>(name: string): FormDraft<T> | null {
    const key = this.key(name);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const draft = JSON.parse(raw) as FormDraft<T>;
      const age = Date.now() - new Date(draft.savedAt).getTime();
      if (!draft?.value || !Number.isFinite(age) || age < 0 || age > DRAFT_TTL_MS) {
        localStorage.removeItem(key);
        return null;
      }
      return draft;
    } catch {
      return null;
    }
  }

  clear(name: string): void {
    const key = this.key(name);
    if (!key) return;
    try {
      localStorage.removeItem(key);
    } catch {
      // sin almacenamiento disponible no hay nada que borrar
    }
  }

  /** Borra todos los borradores de este navegador (cierre de sesión) */
  clearAll(): void {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(PREFIX)) keys.push(key);
      }
      keys.forEach((key) => localStorage.removeItem(key));
    } catch {
      // sin almacenamiento disponible no hay nada que borrar
    }
  }
}

import { formatRelativeTime } from './relative-time';

describe('formatRelativeTime', () => {
  const now = new Date(2026, 10, 18, 15, 0, 0);

  it('indica "Ahora mismo" para menos de un minuto', () => {
    expect(formatRelativeTime(new Date(now.getTime() - 10_000), now)).toBe('Ahora mismo');
  });

  it('usa minutos y horas del mismo día', () => {
    expect(formatRelativeTime(new Date(now.getTime() - 5 * 60_000), now)).toBe('Hace 5 minutos');
    expect(formatRelativeTime(new Date(now.getTime() - 2 * 3_600_000), now)).toBe('Hace 2 horas');
  });

  it('indica "Ayer" y días', () => {
    expect(formatRelativeTime(new Date(2026, 10, 17, 9, 0), now)).toBe('Ayer');
    expect(formatRelativeTime(new Date(2026, 10, 15, 9, 0), now)).toBe('Hace 3 días');
  });

  it('devuelve vacío si la fecha no es válida', () => {
    expect(formatRelativeTime('no-es-fecha', now)).toBe('');
  });
});

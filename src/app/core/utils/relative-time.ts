/**
 * Fecha relativa en español: "Hace 5 minutos", "Ayer", "Hace 3 días"…
 * Para fechas de más de una semana devuelve la fecha corta.
 */
export function formatRelativeTime(value: string | Date, now: Date = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 45) return 'Ahora mismo';

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes === 1 ? 'Hace 1 minuto' : `Hace ${minutes} minutos`;

  const hours = Math.round(minutes / 60);
  if (hours < 24 && sameDay(date, now)) return hours === 1 ? 'Hace 1 hora' : `Hace ${hours} horas`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Ayer';

  const days = Math.round((startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000);
  if (days > 1 && days < 7) return `Hace ${days} días`;

  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function sameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

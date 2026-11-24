export function formatearTiempoTranscurrido(instanteEnvio: string, ahora: number): string {
  const diferencia = Math.max(0, ahora - new Date(instanteEnvio).getTime());
  const totalSegundos = Math.floor(diferencia / 1000);
  const h = Math.floor(totalSegundos / 3600);
  const m = Math.floor((totalSegundos % 3600) / 60);
  const s = totalSegundos % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function obtenerColorPorEspera(instanteEnvio: string, ahora: number): string {
  const minutos = (ahora - new Date(instanteEnvio).getTime()) / 60000;
  if (minutos < 5) return 'text-emerald-400';
  if (minutos < 10) return 'text-yellow-400';
  if (minutos < 15) return 'text-orange-400';
  return 'text-rose-400';
}

export function formatElapsed(sentAt: string, now: number): string {
  const diff = Math.max(0, now - new Date(sentAt).getTime());
  const totalSecs = Math.floor(diff / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function getElapsedColor(sentAt: string, now: number): string {
  const mins = (now - new Date(sentAt).getTime()) / 60000;
  if (mins < 5) return 'text-emerald-400';
  if (mins < 10) return 'text-yellow-400';
  if (mins < 15) return 'text-orange-400';
  return 'text-rose-400';
}

const formatter = new Intl.DateTimeFormat('es-BO', {
  timeZone: 'America/La_Paz',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatStayStartTime(startTime: Date): string {
  return formatter.format(startTime);
}

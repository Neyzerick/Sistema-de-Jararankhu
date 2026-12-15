const minuteMs = 60_000;

export function yapaSlots(thresholds: number[], stayStart: Date, memberStart: Date) {
  // Cada umbral se cuenta desde que la persona está en el grupo con la estadía
  // en marcha. Quien se incorpora más tarde empieza a acumular desde su ingreso.
  const start = Math.max(stayStart.getTime(), memberStart.getTime());
  return thresholds.map((afterMinutes, index) => ({
    afterMinutes,
    ordinal: index + 1,
    availableAt: new Date(start + afterMinutes * minuteMs),
  }));
}

export function selectYapa(
  thresholds: number[],
  stayStart: Date,
  members: { id: string; startTime: Date }[],
  redeemed: { yapaMemberId: string | null; yapaAfterMinutes: number | null }[],
  now: Date,
) {
  // El cupo pertenece a una persona y a un tramo concretos. Una reserva previa
  // ocupa ese cupo aunque el producto todavía siga en el borrador.
  const used = new Set(redeemed.map(({ yapaMemberId, yapaAfterMinutes }) => `${yapaMemberId}:${yapaAfterMinutes}`));
  // Entre los cupos disponibles se atiende primero el tramo más bajo y después
  // a quien lo alcanzó antes. El identificador desempata ingresos simultáneos.
  return members.flatMap((member) => yapaSlots(thresholds, stayStart, member.startTime)
    .filter((slot) => slot.availableAt <= now && !used.has(`${member.id}:${slot.afterMinutes}`))
    .map((slot) => ({ ...slot, memberId: member.id })))
    .sort((first, second) => first.ordinal - second.ordinal ||
      first.availableAt.getTime() - second.availableAt.getTime() ||
      first.memberId.localeCompare(second.memberId))[0];
}


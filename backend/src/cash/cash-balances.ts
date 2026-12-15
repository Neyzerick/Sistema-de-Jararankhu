import { BadRequestException } from '@nestjs/common';

type TenderRecord = { method: string; amount: unknown; amountCash?: unknown; amountQr?: unknown };

export function getTenderAmounts(record: TenderRecord) {
  const amount = Number(record.amount);
  if (record.method === 'MIXTO') {
    return { amountCash: Number(record.amountCash ?? 0), amountQr: Number(record.amountQr ?? 0) };
  }
  return record.method === 'QR' || record.method === 'TRANSFERENCIA'
    ? { amountCash: 0, amountQr: amount }
    : { amountCash: record.method === 'EFECTIVO' ? amount : 0, amountQr: 0 };
}

export function getMovementTender(record: TenderRecord) {
  // Los movimientos históricos sin un desglose digital se registraban en efectivo.
  const isDigital = record.method === 'QR' || (record.method === 'MIXTO' && record.amountQr != null);
  return getTenderAmounts(isDigital ? record : { ...record, method: 'EFECTIVO' });
}

export function resolveTender(method: 'EFECTIVO' | 'QR' | 'MIXTO', amount: number, split: {
  amountCash?: number;
  amountQr?: number;
}) {
  if (method !== 'MIXTO') {
    const amounts = getTenderAmounts({ method, amount });
    if ((split.amountCash != null && split.amountCash !== amounts.amountCash) ||
      (split.amountQr != null && split.amountQr !== amounts.amountQr)) {
      throw new BadRequestException('La división no coincide con el medio de pago indicado');
    }
    return amounts;
  }
  const { amountCash, amountQr } = split;
  if (amountCash == null || amountQr == null || amountCash <= 0 || amountQr <= 0 ||
    Math.round(amountCash * 100) + Math.round(amountQr * 100) !== Math.round(amount * 100)) {
    throw new BadRequestException('En un pago mixto ambos importes deben ser mayores a cero y sumar el total');
  }
  return { amountCash, amountQr };
}

export function validateBalanceReduction(
  available: { expectedCash: number; qrBalance: number },
  change: { amountCash: number; amountQr: number },
) {
  if (Math.round(change.amountCash * 100) < Math.min(0, -Math.round(available.expectedCash * 100))) {
    throw new BadRequestException('La operación supera el saldo disponible en efectivo');
  }
  if (Math.round(change.amountQr * 100) < Math.min(0, -Math.round(available.qrBalance * 100))) {
    throw new BadRequestException('La operación supera el saldo disponible en QR');
  }
}

/** Mantiene efectivo y QR como libros separados; tarjeta no es un medio operativo. */
export function calculateBalances(
  initialCash: number,
  payments: TenderRecord[],
  movements: Array<TenderRecord & { type: string }>,
) {
  let totalCashSales = 0;
  let totalQrSales = 0;
  let totalCashIn = 0;
  let totalCashOut = 0;
  let totalQrIn = 0;
  let totalQrOut = 0;

  for (const payment of payments) {
    const split = getTenderAmounts(payment);
    totalCashSales += split.amountCash;
    totalQrSales += split.amountQr;
  }

  for (const movement of movements) {
    const split = getMovementTender(movement);
    if (movement.type === 'INGRESO') {
      totalCashIn += split.amountCash;
      totalQrIn += split.amountQr;
    } else if (movement.type === 'EGRESO') {
      totalCashOut += split.amountCash;
      totalQrOut += split.amountQr;
    }
  }

  // El arqueo compara el dinero físico con el fondo inicial, las ventas en efectivo
  // y los movimientos de ese medio. El saldo QR se calcula por separado.
  const expectedCash = Number((initialCash + totalCashSales + totalCashIn - totalCashOut).toFixed(2));
  const qrBalance = Number((totalQrSales + totalQrIn - totalQrOut).toFixed(2));
  return {
    totalCashSales: Number(totalCashSales.toFixed(2)),
    totalQrSales: Number(totalQrSales.toFixed(2)),
    totalCashIn: Number(totalCashIn.toFixed(2)),
    totalCashOut: Number(totalCashOut.toFixed(2)),
    totalQrIn: Number(totalQrIn.toFixed(2)),
    totalQrOut: Number(totalQrOut.toFixed(2)),
    expectedCash,
    qrBalance,
    totalSales: Number((totalCashSales + totalQrSales).toFixed(2)),
    totalIngresos: Number((totalCashSales + totalQrSales + totalCashIn + totalQrIn).toFixed(2)),
    totalEgresos: Number((totalCashOut + totalQrOut).toFixed(2)),
  };
}


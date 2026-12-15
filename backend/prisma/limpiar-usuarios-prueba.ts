import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Identidades de las pruebas de autenticación en test/auth.e2e-spec.ts.
const identidades = [
  { prefijo: 'mesero', nombres: 'Mesero', apellidos: 'Prueba', dominio: 'jararankhu.local' },
  { prefijo: 'lock_user', nombres: 'Lock', apellidos: 'Prueba', dominio: 'jararankhu.local' },
  { prefijo: 'pwd_weak', nombres: 'Clave', apellidos: 'Debil', dominio: 'test.local' },
  { prefijo: 'del_user', nombres: 'Eliminar', apellidos: 'Usuario', dominio: 'test.local' },
  { prefijo: 'cashier_del', nombres: 'Cajero', apellidos: 'Historial', dominio: 'test.local' },
];

async function limpiar(tx: Prisma.TransactionClient, aplicar: boolean) {
  const candidatos = await tx.user.findMany({
    where: { OR: identidades.map(({ prefijo }) => ({ username: { startsWith: `${prefijo}_` } })) },
    orderBy: { username: 'asc' },
    select: {
      id: true, username: true, firstName: true, lastName: true, email: true,
      userRoles: { select: { role: { select: { name: true } } } },
      _count: { select: {
        stays: true, orders: true, payments: true, cashMovements: true,
        closedCashShifts: true, createdPricingSchemes: true,
      } },
      openedCashShifts: { select: {
        id: true, status: true, closedByUserId: true, shiftType: true,
        initialCash: true, actualCash: true, cashCarryover: true,
        _count: { select: { payments: true, movements: true } },
      } },
    },
  });

  const usuarios: { id: string; username: string; turnos: string[] }[] = [];
  const omitidos: string[] = [];
  for (const usuario of candidatos) {
    const identidad = identidades.find(({ prefijo }) =>
      new RegExp(`^${prefijo}_\\d{13}$`).test(usuario.username),
    );
    if (!identidad ||
        usuario.firstName !== identidad.nombres ||
        usuario.lastName !== identidad.apellidos ||
        usuario.email !== `${usuario.username}@${identidad.dominio}`) continue;

    const turnos = usuario.openedCashShifts;
    const vinculados = usuario._count;
    const turnosDePrueba = identidad.prefijo === 'cashier_del' && turnos.length === 1 &&
      turnos.every((turno) =>
        turno.status === 'CERRADO' && turno.closedByUserId === usuario.id &&
        turno.shiftType === 'MANANA' && turno.initialCash.equals(100) &&
        turno.actualCash?.equals(100) && (turno.cashCarryover === null || turno.cashCarryover.isZero()) &&
        turno._count.payments === 0 && turno._count.movements === 0,
      );
    if (usuario.userRoles.some(({ role }) => role.name === 'ADMINISTRADOR') ||
        vinculados.stays || vinculados.orders || vinculados.payments || vinculados.cashMovements ||
        vinculados.createdPricingSchemes || vinculados.closedCashShifts !== turnos.length ||
        (turnos.length > 0 && !turnosDePrueba)) {
      omitidos.push(usuario.username);
      continue;
    }
    usuarios.push({ id: usuario.id, username: usuario.username, turnos: turnos.map(({ id }) => id) });
  }

  const turnoIds = usuarios.flatMap(({ turnos }) => turnos);
  if (aplicar && usuarios.length > 0) {
    const turnos = await tx.cashShift.deleteMany({
      where: { id: { in: turnoIds }, movements: { none: {} }, payments: { none: {} } },
    });
    if (turnos.count !== turnoIds.length) {
      throw new Error('Los turnos cambiaron durante la limpieza');
    }
    const eliminados = await tx.user.deleteMany({
      where: { id: { in: usuarios.map(({ id }) => id) } },
    });
    if (eliminados.count !== usuarios.length) {
      throw new Error('Las cuentas cambiaron durante la limpieza');
    }
    await tx.auditLog.create({
      data: {
        action: 'TEST_USERS_CLEANUP',
        entity: 'User',
        details: { source: 'auth.e2e-spec.ts', users: usuarios },
      },
    });
  }

  return { usuarios, omitidos, turnos: turnoIds.length };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--aplicar')) {
    console.error('Uso: npm run db:limpiar-pruebas [-- --aplicar]');
    process.exitCode = 1;
    return;
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('Falta configurar DATABASE_URL.');
    process.exitCode = 1;
    return;
  }

  const aplicar = args[0] === '--aplicar';
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 7000 }),
  });
  try {
    const resultado = await prisma.$transaction((tx) => limpiar(tx, aplicar), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      timeout: 30000,
    });
    console.log(aplicar ? 'Limpieza aplicada' : 'Vista previa sin cambios');
    console.log(`${resultado.usuarios.length} cuentas y ${resultado.turnos} turnos de prueba`);
    for (const { username, turnos } of resultado.usuarios) {
      console.log(`  @${username} (${turnos.length} turnos)`);
    }
    for (const username of resultado.omitidos) {
      console.log(`  @${username} se conserva por su rol o registros vinculados`);
    }
  } catch (error) {
    const codigo = error instanceof Prisma.PrismaClientKnownRequestError ? ` (${error.code})` : '';
    console.error(`La limpieza no se completó${codigo}.`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

await main();

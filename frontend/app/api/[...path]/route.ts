import type { NextRequest } from 'next/server';
import { reenviarSolicitud } from '@/lib/proxy-api';

export async function GET(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function POST(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function PUT(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function PATCH(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function DELETE(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

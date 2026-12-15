'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';

export function CaptchaIngreso({ reemplazar, enviando, alVerificar, alReintentar }: {
  reemplazar?: string;
  enviando: boolean;
  alVerificar: (token: string) => void;
  alReintentar: (id?: string) => void;
}) {
  const [reto, establecerReto] = useState<{ id: string; image: string } | null>(null);
  const [fallo, establecerFallo] = useState(false);

  useEffect(() => {
    const solicitud = new AbortController();
    const ruta = reemplazar ? `/api/auth/login-captcha?replace=${encodeURIComponent(reemplazar)}` : '/api/auth/login-captcha';
    fetch(ruta, { signal: solicitud.signal, cache: 'no-store' })
      .then(async respuesta => {
        if (!respuesta.ok) throw new Error();
        const datos = await respuesta.json();
        if (typeof datos?.id !== 'string' || typeof datos.image !== 'string' || !datos.image.startsWith('data:image/png;base64,')) {
          throw new Error();
        }
        if (!solicitud.signal.aborted) establecerReto(datos);
      })
      .catch(() => {
        if (!solicitud.signal.aborted) establecerFallo(true);
      });
    return () => solicitud.abort();
  }, [reemplazar]);

  if (fallo) return (
    <div role="alert" className="text-sm text-amber-200">
      No pudimos cargar el código.{' '}
      <button type="button" onClick={() => alReintentar(reto?.id ?? reemplazar)} className="underline">Reintentar verificación</button>
    </div>
  );
  if (!reto) return <p role="status" className="text-sm text-slate-400">Cargando el código…</p>;

  return (
    <div>
      <label htmlFor="codigo-verificacion" className="mb-2 block text-sm font-semibold text-slate-300">
        Escribe el código de la imagen
      </label>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Image
          id="reto-verificacion"
          src={reto.image}
          alt="Código de verificación para iniciar sesión"
          width={170}
          height={65}
          unoptimized
          onError={() => { alVerificar(''); establecerFallo(true); }}
          className="h-auto max-w-full rounded-lg"
        />
        <input
          id="codigo-verificacion"
          aria-describedby="reto-verificacion"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={4}
          required
          disabled={enviando}
          onChange={evento => {
            const codigo = evento.target.value.trim().toUpperCase();
            alVerificar(/^[A-Z0-9]{4}$/.test(codigo) ? `${reto.id}.${codigo}` : '');
          }}
          className="min-w-24 flex-1 rounded-xl border border-white/10 bg-[#16213a] px-4 py-3 text-sm uppercase text-white outline-none focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
        />
      </div>
      <button
        type="button"
        disabled={enviando}
        onClick={() => alReintentar(reto.id)}
        className="mt-2 text-sm font-semibold text-[#f0abfc] hover:underline disabled:opacity-60"
      >
        Cambiar código
      </button>
    </div>
  );
}

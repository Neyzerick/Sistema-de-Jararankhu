'use client';

import Image from 'next/image';
import { RefreshCw, UtensilsCrossed } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import logo from '@/public/img/logo-jararankhu-transparente.png';

type ProductoPublico = {
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number | null;
};

type DatosMenuPublico = {
  categories: { name: string; products: ProductoPublico[] }[];
};

function formatearPrecio(precio: number | null) {
  if (precio === null) return 'Incluido con tu estadía';
  return new Intl.NumberFormat('es-BO', {
    style: 'currency',
    currency: 'BOB',
    minimumFractionDigits: precio % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(precio);
}

function ImagenProductoPublico({ producto: productoLocal }: { producto: ProductoPublico }) {
  const [fallo, establecerFallo] = useState(false);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-800/60" aria-hidden={!productoLocal.imageUrl}>
      {productoLocal.imageUrl && !fallo && (
        // Las imágenes se administran desde el catálogo y pueden tener una URL externa.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={productoLocal.imageUrl}
          alt={productoLocal.name}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => establecerFallo(true)}
        />
      )}
    </div>
  );
}

function TarjetaProductoPublico({ producto: productoLocal }: { producto: ProductoPublico }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/55 shadow-lg shadow-slate-950/20 transition duration-200 sm:hover:-translate-y-1 sm:hover:border-amber-300/35 sm:hover:shadow-xl sm:hover:shadow-slate-950/35">
      <ImagenProductoPublico producto={productoLocal} />
      <div className="flex min-h-30 flex-col gap-2 p-3 sm:min-h-32 sm:p-4">
        <h3 className="text-sm font-extrabold leading-snug text-white sm:text-base">{productoLocal.name}</h3>
        {productoLocal.description && (
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">{productoLocal.description}</p>
        )}
        <p className="mt-auto pt-1 text-sm font-black text-amber-300 sm:text-base">{formatearPrecio(productoLocal.price)}</p>
      </div>
    </article>
  );
}

// Consulta el catálogo público que puede abrir un visitante desde el QR sin iniciar sesión.
export function MenuPublico() {
  const [menu, establecerMenu] = useState<DatosMenuPublico | null>(null);
  const [error, establecerError] = useState(false);
  const [categoriaActiva, establecerCategoriaActiva] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    establecerError(false);
    try {
      establecerMenu(await consultarApi<DatosMenuPublico>('/public/menu'));
    } catch {
      establecerError(true);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const categoriasVisibles = useMemo(() => menu?.categories.filter((categoria) =>
    categoriaActiva === null || categoria.name === categoriaActiva,
  ) ?? [], [categoriaActiva, menu]);

  return (
    <main className="min-h-screen bg-[#0b1220] text-slate-100">
      <header className="border-b border-white/10 bg-[radial-gradient(circle_at_top,_#243c68,_#101a31_55%,_#0b1220)] px-5 py-7 sm:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Image src={logo} alt="Jararankhu Anticafé" priority className="h-auto w-36 shrink-0 sm:w-44" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-300">Jararankhu Anticafé</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">Nuestro menú</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">Elige algo rico para acompañar tu estadía.</p>
          </div>
        </div>
      </header>

      <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10" aria-live="polite">
        {!menu && !error && (
          <div className="flex min-h-60 items-center justify-center gap-3 text-slate-300">
            <RefreshCw aria-hidden="true" className="size-5 animate-spin" /> Cargando menú…
          </div>
        )}

        {error && (
          <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center">
            <p className="font-bold text-rose-100">No se pudo cargar el menú.</p>
            <button type="button" onClick={() => void cargar()} className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20">
              Reintentar
            </button>
          </div>
        )}

        {menu && menu.categories.length === 0 && (
          <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-center text-slate-300">
            <UtensilsCrossed aria-hidden="true" className="size-8 text-amber-300" />
            <p className="font-semibold">Pronto tendremos opciones disponibles.</p>
          </div>
        )}

        {menu && menu.categories.length > 0 && (
          <nav aria-label="Filtrar productos por categoría" className="sticky top-0 z-10 -mx-4 mb-7 border-y border-white/10 bg-[#0b1220]/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/5 sm:px-4">
            <div role="tablist" aria-label="Categorías" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
              <button
                type="button"
                role="tab"
                aria-selected={categoriaActiva === null}
                onClick={() => establecerCategoriaActiva(null)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold transition ${categoriaActiva === null ? 'border-amber-300 bg-amber-300 text-slate-950' : 'border-white/15 bg-slate-900/70 text-slate-200 hover:border-white/35 hover:bg-white/10'}`}
              >
                Todo
              </button>
              {menu.categories.map((categoria) => (
                <button
                  key={categoria.name}
                  type="button"
                  role="tab"
                  aria-selected={categoriaActiva === categoria.name}
                  onClick={() => establecerCategoriaActiva(categoria.name)}
                  className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold transition ${categoriaActiva === categoria.name ? 'border-amber-300 bg-amber-300 text-slate-950' : 'border-white/15 bg-slate-900/70 text-slate-200 hover:border-white/35 hover:bg-white/10'}`}
                >
                  {categoria.name}
                </button>
              ))}
            </div>
          </nav>
        )}

        {categoriasVisibles.map((categoria) => (
          <section key={categoria.name} className="mb-10 last:mb-0" aria-labelledby={`category-${categoria.name}`}>
            <h2 id={`category-${categoria.name}`} className="mb-4 text-xl font-black text-white sm:text-2xl">{categoria.name}</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {categoria.products.map((producto, indice) => (
                <TarjetaProductoPublico key={`${producto.name}-${indice}`} producto={producto} />
              ))}
            </div>
          </section>
        ))}
      </section>

      <footer className="border-t border-white/10 px-5 py-6 text-center text-xs text-slate-400">
        Los productos y precios se actualizan desde Jararankhu Anticafé.
      </footer>
    </main>
  );
}

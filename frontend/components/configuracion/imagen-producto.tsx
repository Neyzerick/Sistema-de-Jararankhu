import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';

const formatos = ['image/jpeg', 'image/png', 'image/webp'];
const maximoBytes = 5 * 1024 * 1024;

export function ImagenProducto({ imagen, archivoPendiente, deshabilitado, alSeleccionar, alEliminar }: {
  imagen: string;
  archivoPendiente?: string;
  deshabilitado: boolean;
  alSeleccionar: (archivo: File) => void;
  alEliminar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [arrastrando, establecerArrastrando] = useState(false);
  const [error, establecerError] = useState('');

  function seleccionar(archivos: FileList | null) {
    if (deshabilitado || !archivos?.length) return;
    if (archivos.length !== 1) {
      establecerError('Elige una sola imagen.');
      return;
    }
    const archivo = archivos[0];
    if ((archivo.type && !formatos.includes(archivo.type)) || !archivo.size || archivo.size > maximoBytes) {
      establecerError('Elige una imagen JPG, PNG o WebP de hasta 5 MB.');
      return;
    }
    establecerError('');
    alSeleccionar(archivo);
  }

  function soltar(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault();
    establecerArrastrando(false);
    seleccionar(evento.dataTransfer.files);
  }

  return (
    <div className="space-y-1.5 sm:col-span-2">
      <p className="text-xs font-semibold text-slate-300">Imagen del producto</p>
      <div className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3 transition-colors ${arrastrando
        ? 'border-violet-400 bg-violet-500/15' : 'border-white/15 bg-[#09101c]'}`}
        onDragOver={(evento) => {
          if (!evento.dataTransfer.types.includes('Files')) return;
          evento.preventDefault();
          evento.dataTransfer.dropEffect = deshabilitado ? 'none' : 'copy';
          if (!deshabilitado) establecerArrastrando(true);
        }}
        onDragLeave={(evento) => {
          if (!(evento.relatedTarget instanceof Node && evento.currentTarget.contains(evento.relatedTarget))) establecerArrastrando(false);
        }}
        onDrop={soltar}>
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-white/5 text-violet-300">
          {imagen ? (
            // La vista previa puede tener una URL temporal del navegador.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imagen} alt="Vista previa de la imagen del producto" className="size-full object-cover" />
          ) : <ImagePlus aria-hidden="true" className="size-6" />}
        </div>
        <div className="min-w-0 flex-1 basis-44 space-y-2">
          <p className="break-words text-xs text-slate-400">
            {archivoPendiente || 'Arrastra una imagen o elige un archivo. JPG, PNG o WebP, hasta 5 MB.'}
          </p>
          <input ref={entrada} type="file" accept={formatos.join(',')} aria-label="Imagen del producto"
            className="hidden" disabled={deshabilitado}
            onChange={(evento) => {
              seleccionar(evento.currentTarget.files);
              evento.currentTarget.value = '';
            }} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={deshabilitado} onClick={() => entrada.current?.click()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 text-xs font-bold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50">
              <Upload aria-hidden="true" className="size-3.5" /> {imagen ? 'Cambiar imagen' : 'Elegir imagen'}
            </button>
            {imagen && (
              <button type="button" disabled={deshabilitado} onClick={() => { establecerError(''); alEliminar(); }}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-rose-200 hover:bg-rose-500/15 disabled:opacity-50">
                <Trash2 aria-hidden="true" className="size-3.5" /> Quitar imagen
              </button>
            )}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

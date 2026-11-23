import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';

const formats = ['image/jpeg', 'image/png', 'image/webp'];
const maxBytes = 5 * 1024 * 1024;

export function ImagenProducto({ image, pendingFile, disabled, onSelect, onRemove }: {
  image: string;
  pendingFile?: string;
  disabled: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  function select(files: FileList | null) {
    if (disabled || !files?.length) return;
    if (files.length !== 1) {
      setError('Elige una sola imagen.');
      return;
    }
    const file = files[0];
    if ((file.type && !formats.includes(file.type)) || !file.size || file.size > maxBytes) {
      setError('Elige una imagen JPG, PNG o WebP de hasta 5 MB.');
      return;
    }
    setError('');
    onSelect(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    select(event.dataTransfer.files);
  }

  return (
    <div className="space-y-1.5 sm:col-span-2">
      <p className="text-xs font-semibold text-slate-300">Imagen del producto</p>
      <div className={`flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-3 transition-colors ${dragging
        ? 'border-violet-400 bg-violet-500/15' : 'border-white/15 bg-[#09101c]'}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
        }}
        onDrop={drop}>
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-white/5 text-violet-300">
          {image ? (
            // La vista previa puede tener una URL temporal del navegador.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="Vista previa de la imagen del producto" className="size-full object-cover" />
          ) : <ImagePlus aria-hidden="true" className="size-6" />}
        </div>
        <div className="min-w-0 flex-1 basis-44 space-y-2">
          <p className="break-words text-xs text-slate-400">
            {pendingFile || 'Arrastra una imagen o elige un archivo. JPG, PNG o WebP, hasta 5 MB.'}
          </p>
          <input ref={input} type="file" accept={formats.join(',')} aria-label="Imagen del producto"
            className="hidden" disabled={disabled}
            onChange={(event) => {
              select(event.currentTarget.files);
              event.currentTarget.value = '';
            }} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={disabled} onClick={() => input.current?.click()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-2.5 text-xs font-bold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50">
              <Upload aria-hidden="true" className="size-3.5" /> {image ? 'Cambiar imagen' : 'Elegir imagen'}
            </button>
            {image && (
              <button type="button" disabled={disabled} onClick={() => { setError(''); onRemove(); }}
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

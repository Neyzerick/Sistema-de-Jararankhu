import { useId, useState } from 'react';
import { obtenerMensajeError } from '@/lib/errores';
import type { CategoriaMenu } from '@/lib/catalogo';
import { useEditorProducto, type ProductoCatalogo, type GuardarProducto } from './editor-producto';
import { accionArchivoProducto } from './presentacion-producto';

export interface PropiedadesProductoEnLista {
  producto: ProductoCatalogo;
  categorias: CategoriaMenu[];
  oculto: boolean;
  alGuardar: GuardarProducto;
  alArchivar: () => Promise<void>;
  alEliminar: () => Promise<void>;
}

export function useEdicionProductoEnLista({ producto, alGuardar, alArchivar, alEliminar }: PropiedadesProductoEnLista) {
  const idFormulario = useId();
  const [editando, establecerEditando] = useState(false);
  const [ocupado, establecerOcupado] = useState(false);
  const [error, establecerError] = useState('');
  const editor = useEditorProducto(producto, async (cambios, imagen) => {
    await alGuardar(cambios, imagen);
    establecerEditando(false);
  });
  const accion = accionArchivoProducto(producto, alArchivar, alEliminar);

  function abrirEditor() {
    establecerError('');
    establecerEditando(true);
  }

  function cerrarEditor() {
    editor.restablecer();
    establecerEditando(false);
  }

  async function ejecutarAccion(ejecutar: () => Promise<void>, valorAlternativo: string) {
    establecerError('');
    establecerOcupado(true);
    try {
      await ejecutar();
    } catch (error) {
      establecerError(obtenerMensajeError(error, valorAlternativo));
    } finally {
      establecerOcupado(false);
    }
  }

  return {
    editor, editando, error, idFormulario, cerrarEditor,
    acciones: {
      producto, editando, idFormulario, ocupado, accion,
      alEditar: abrirEditor,
      alAlternar: () => void ejecutarAccion(
        () => alGuardar({ isAvailable: !producto.isAvailable }),
        'No se pudo cambiar la disponibilidad del producto',
      ),
      alEjecutar: () => void ejecutarAccion(accion.run, 'No se pudo actualizar el producto'),
    },
  };
}

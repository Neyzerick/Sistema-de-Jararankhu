import { useId, useState } from 'react';
import { getErrorMessage } from '@/lib/errors';
import type { CategoriaMenu } from '@/lib/catalogo';
import { useEditorProducto, type CatalogProduct, type GuardarProducto } from './editor-producto';
import { accionArchivoProducto } from './presentacion-producto';

export interface ProductoEnListaProps {
  product: CatalogProduct;
  categories: CategoriaMenu[];
  hidden: boolean;
  onSave: GuardarProducto;
  onArchive: () => Promise<void>;
  onRemove: () => Promise<void>;
}

export function useEdicionProductoEnLista({ product, onSave, onArchive, onRemove }: ProductoEnListaProps) {
  const formId = useId();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editor = useEditorProducto(product, async (changes, image) => {
    await onSave(changes, image);
    setEditing(false);
  });
  const action = accionArchivoProducto(product, onArchive, onRemove);

  function openEditor() {
    setError('');
    setEditing(true);
  }

  function closeEditor() {
    editor.reset();
    setEditing(false);
  }

  async function runAction(run: () => Promise<void>, fallback: string) {
    setError('');
    setBusy(true);
    try {
      await run();
    } catch (error) {
      setError(getErrorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }

  return {
    editor, editing, error, formId, closeEditor,
    actions: {
      product, editing, formId, busy, action,
      onEdit: openEditor,
      onToggle: () => void runAction(
        () => onSave({ isAvailable: !product.isAvailable }),
        'No se pudo cambiar la disponibilidad del producto',
      ),
      onAction: () => void runAction(action.run, 'No se pudo actualizar el producto'),
    },
  };
}

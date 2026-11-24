import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import type { ComandaCocina } from './tipos-cocina';
import { usePreparacion, type AvisoCocina } from './use-preparacion';

export function useCocina() {
  const [comandas, establecerComandas] = useState<ComandaCocina[]>([]);
  const [cargando, establecerCargando] = useState(true);
  const [actualizando, establecerActualizando] = useState(false);
  const [sonidoActivo, establecerSonidoActivo] = useState(true);
  const [aviso, establecerAviso] = useState<AvisoCocina | null>(null);
  const [horaActual, establecerHoraActual] = useState<number>(0);
  // Filtro por estado
  const [pestanaFiltro, establecerPestanaFiltro] = useState<'ALL' | 'EN_PREPARACION' | 'LISTO'>('ALL');

  // Grupos colapsados (por defecto todos expandidos para ver los pedidos que llegan)
  const [idsGruposPlegados, establecerGruposPlegados] = useState<Set<string>>(new Set());

  const alternarGrupoPlegado = (idEstadia: string) => {
    establecerGruposPlegados((anterior) => {
      const siguiente = new Set(anterior);
      if (siguiente.has(idEstadia)) siguiente.delete(idEstadia);
      else siguiente.add(idEstadia);
      return siguiente;
    });
  };

  const expandirGrupos = () => establecerGruposPlegados(new Set());
  const plegarGrupos = () => {
    const idsVisibles = new Set(comandasFiltradas.map((o) => o.stayId));
    establecerGruposPlegados(idsVisibles);
  };

  const pedidosAnteriores = useRef<Set<string>>(new Set());

  // Temporizador en vivo (cada segundo)
  useEffect(() => {
    const t = setInterval(() => establecerHoraActual(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Solo la consulta más reciente puede actualizar las comandas del tablero.
  const ultimaCarga = useRef(0);
  const cargarComandas = useCallback(async (enSegundoPlano = false) => {
    const carga = ultimaCarga.current + 1;
    ultimaCarga.current = carga;
    try {
      if (!enSegundoPlano) establecerActualizando(true);
      const datos = await consultarApi<ComandaCocina[]>('/orders/kitchen');
      // Defensa adicional de interfaz: Cocina solo puede mostrar pedidos que
      // tengan una fecha real de envío, aunque una respuesta vieja llegue aquí.
      if (carga !== ultimaCarga.current) return;
      const comandasEnviadas = datos.filter((pedidoLocal) => Boolean(pedidoLocal.sentAt));
      establecerComandas(comandasEnviadas);

      // Notificación de sonido si llegaron nuevos pedidos
      if (enSegundoPlano && sonidoActivo && comandasEnviadas.some(pedidoLocal => !pedidosAnteriores.current.has(pedidoLocal.id))) {
        try {
          const audio = new Audio('/sounds/aviso-cocina.wav');
          audio.volume = 0.6;
          audio.play().catch(() => { });
        } catch { }
      }
      pedidosAnteriores.current = new Set(comandasEnviadas.map(pedidoLocal => pedidoLocal.id));
    } catch (errorCapturado) {
      if (!enSegundoPlano && carga === ultimaCarga.current) establecerAviso({ tipo: 'error', mensaje: obtenerMensajeError(errorCapturado, 'Error al cargar pedidos') });
    } finally {
      if (carga === ultimaCarga.current) {
        establecerCargando(false);
        establecerActualizando(false);
      }
    }
  }, [sonidoActivo]);

  useEffect(() => {
    void cargarComandas();
    const intervalo = setInterval(() => void cargarComandas(true), 10000);
    return () => {
      clearInterval(intervalo);
      ultimaCarga.current++;
    };
  }, [cargarComandas]);

  // Retirar el aviso de confirmación o error cuando vence su temporizador.
  useEffect(() => {
    if (aviso) {
      const t = setTimeout(() => establecerAviso(null), 3500);
      return () => clearTimeout(t);
    }
  }, [aviso]);

  function aplicarProducto(comanda: ComandaCocina, id: string) {
    ultimaCarga.current++;
    const confirmado = comanda.items.find(elemento => elemento.id === id);
    if (!confirmado) return;
    establecerComandas(anterior => anterior.map(pedido => pedido.id === comanda.id ? {
      ...pedido, status: comanda.status,
      items: pedido.items.map(elemento => elemento.id === id ? confirmado : elemento),
    } : pedido));
  }

  const preparacion = usePreparacion(aplicarProducto, () => cargarComandas(true), establecerAviso);

  // Al chef solo le aparecen los ítems que NO han sido entregados; los ya entregados desaparecen de su comanda
  const comandasActivas = useMemo(() => {
    return comandas
      .map((o) => ({
        ...o,
        items: o.items.filter((i) => i.status !== 'ENTREGADO' && i.status !== 'CANCELADO'),
      }))
      .filter((o) => o.items.length > 0);
  }, [comandas]);

  const comandasFiltradas = comandasActivas.filter((o) => {
    const tieneElementosPendientes = o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE');
    const comandaLista = o.status === 'LISTO' || !tieneElementosPendientes;
    if (pestanaFiltro === 'EN_PREPARACION') return tieneElementosPendientes;
    if (pestanaFiltro === 'LISTO') return comandaLista;
    return true;
  });
  const resumen = useMemo(() => {
    const enPreparacion = comandasActivas.filter((o) => o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE')).length;
    const listo = comandasActivas.filter((o) => o.status === 'LISTO' || !o.items.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE')).length;
    return { inPrep: enPreparacion, ready: listo, total: comandasActivas.length };
  }, [comandasActivas]);

  const comandasPorEstadia = comandasFiltradas.reduce<Record<string, ComandaCocina[]>>((grupos, pedido) => {
    (grupos[pedido.stayId] ??= []).push(pedido);
    return grupos;
  }, {});

  return { cargando, actualizando, sonidoActivo, establecerSonidoActivo, cargarComandas, aviso, horaActual,
    pestanaFiltro, establecerPestanaFiltro, resumen, comandasPorEstadia, idsGruposPlegados, alternarGrupoPlegado,
    expandirGrupos, plegarGrupos, preparacion };
}

export type EstadoCocina = ReturnType<typeof useCocina>;

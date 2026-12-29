import { z } from 'zod';

import type { AlmacenMarcas } from '../aplicacion/puertos/almacen-marcas';

const BASE = 'gesthor-limpieza';
const MARCAS = 'marcas';

/** Lo guardado pudo escribirlo otra versión de la app: lo que no encaja se ignora. */
const esquemaMarca = z.object({
  id: z.uuid(),
  orden: z.int(),
  sedeId: z.uuid(),
  miembroId: z.uuid(),
  habitacionId: z.uuid(),
  numero: z.string(),
  nuevo: z.enum(['limpia', 'sucia']),
  sobre: z.uuid().nullable(),
  fecha: z.iso.date(),
  intentada: z.boolean(),
  rechazo: z.enum(['otro-dia', 'cambio-otro', 'no-es-tuya', 'sin-permiso']).nullable(),
});

const terminar = <T>(pedido: IDBRequest<T>): Promise<T> =>
  new Promise((listo, falla) => {
    pedido.onsuccess = () => {
      listo(pedido.result);
    };
    pedido.onerror = () => {
      falla(pedido.error ?? new Error('IndexedDB'));
    };
  });

function abrir(): Promise<IDBDatabase> {
  const pedido = indexedDB.open(BASE, 1);
  pedido.onupgradeneeded = () => {
    pedido.result.createObjectStore(MARCAS, { keyPath: 'id' });
  };
  return terminar(pedido);
}

/** Sin IndexedDB, llena o bloqueada: quien llama sigue como si no hubiera dónde guardar. */
async function conBase<T>(trabajo: (base: IDBDatabase) => Promise<T>, siFalla: T): Promise<T> {
  try {
    const base = await abrir();
    try {
      return await trabajo(base);
    } finally {
      base.close();
    }
  } catch {
    return siFalla;
  }
}

/** Escribe y espera a que quede en el disco. */
const alTerminar = (
  base: IDBDatabase,
  escribir: (marcas: IDBObjectStore) => void,
): Promise<boolean> =>
  new Promise((listo) => {
    const transaccion = base.transaction(MARCAS, 'readwrite');
    escribir(transaccion.objectStore(MARCAS));
    transaccion.oncomplete = () => {
      listo(true);
    };
    transaccion.onabort = () => {
      listo(false);
    };
  });

/** Leer y decidir en la misma transacción: entre las dos no cabe otra pestaña. */
const siEsta = (
  id: string,
  decidir: (marcas: IDBObjectStore, guardada: z.output<typeof esquemaMarca>) => boolean,
): Promise<boolean | null> =>
  conBase<boolean | null>(async (base) => {
    let resultado = false;
    const quedo = await alTerminar(base, (marcas) => {
      const pedido: IDBRequest<unknown> = marcas.get(id);
      pedido.onsuccess = () => {
        const guardada = esquemaMarca.safeParse(pedido.result);
        if (guardada.success) resultado = decidir(marcas, guardada.data);
      };
    });
    return quedo ? resultado : null;
  }, null);

/** La fila de marcas en IndexedDB (#104). Nada de esto sale a los registros. */
export const crearAlmacenMarcasIndexedDb = (): AlmacenMarcas => ({
  leer: () =>
    conBase(async (base) => {
      const filas: unknown[] = await terminar(
        base.transaction(MARCAS).objectStore(MARCAS).getAll(),
      );
      return filas
        .flatMap((fila) => {
          const marca = esquemaMarca.safeParse(fila);
          return marca.success ? [marca.data] : [];
        })
        .sort((a, b) => a.orden - b.orden);
    }, null),
  cambiar: (quitar, poner) =>
    conBase(
      (base) =>
        alTerminar(base, (marcas) => {
          for (const id of quitar) marcas.delete(id);
          if (poner) marcas.put(poner);
        }),
      false,
    ),
  intentar: (marca) =>
    siEsta(marca.id, (marcas) => {
      marcas.put({ ...marca, intentada: true });
      return true;
    }),
  retirar: (id) =>
    siEsta(id, (marcas, { intentada }) => {
      if (!intentada) marcas.delete(id);
      return !intentada;
    }),
  enTurno: async (trabajo) => {
    // Los navegadores sin candados se quedan sin turno: la API reconoce la marca repetida.
    if (!('locks' in navigator)) return trabajo();
    await navigator.locks.request(BASE, { ifAvailable: true }, async (turno) => {
      if (turno) await trabajo();
    });
  },
});

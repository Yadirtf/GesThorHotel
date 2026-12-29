import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { BEA, hotelConReparto } from './datos-reparto';

// Lo guardado en el celular para los flujos sin señal (solo pruebas).
const ALMACEN = 'marcas';

const listo = <T>(pedido: IDBRequest<T>): Promise<T> =>
  new Promise((si, no) => {
    pedido.onsuccess = () => {
      si(pedido.result);
    };
    pedido.onerror = () => {
      no(pedido.error ?? new Error('IndexedDB'));
    };
  });

async function conMarcas<T>(trabajo: (marcas: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const pedido = indexedDB.open('gesthor-limpieza', 1);
  pedido.onupgradeneeded = () => {
    pedido.result.createObjectStore(ALMACEN, { keyPath: 'id' });
  };
  const base = await listo(pedido);
  const valor = await listo(trabajo(base.transaction(ALMACEN, 'readwrite').objectStore(ALMACEN)));
  base.close();
  return valor;
}

export const marcasGuardadas = (): Promise<unknown[]> => conMarcas((marcas) => marcas.getAll());
export const borrarMarcas = async (): Promise<void> => {
  await conMarcas((marcas) => marcas.clear());
};

/** Bea entra en el mismo celular: tiene sus permisos y ninguna habitación. */
export function deBea(): Manejadores {
  const { manejadores } = hotelConReparto({}, ['limpieza.propias']);
  const acceso = manejadores['GET /api/v1/mi-acceso'];
  return {
    ...manejadores,
    'GET /api/v1/mi-acceso': async (...datos) => {
      const r = await acceso?.(...datos);
      return exito({ ...(r?.ok ? (r.valor as object) : {}), miembroId: BEA });
    },
  };
}

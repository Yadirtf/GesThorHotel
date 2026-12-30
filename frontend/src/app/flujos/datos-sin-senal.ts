import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { BEA, hotelConReparto } from './datos-reparto';

// Lo guardado en el celular para los flujos sin señal (solo pruebas).

const listo = <T>(pedido: IDBRequest<T>): Promise<T> =>
  new Promise((si, no) => {
    pedido.onsuccess = () => {
      si(pedido.result);
    };
    pedido.onerror = () => {
      no(pedido.error ?? new Error('IndexedDB'));
    };
  });

async function con<T>(
  nombre: string,
  almacen: string,
  opciones: IDBObjectStoreParameters | undefined,
  trabajo: (almacen: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const pedido = indexedDB.open(nombre, 1);
  pedido.onupgradeneeded = () => {
    pedido.result.createObjectStore(almacen, opciones);
  };
  const base = await listo(pedido);
  const valor = await listo(trabajo(base.transaction(almacen, 'readwrite').objectStore(almacen)));
  base.close();
  return valor;
}
const conMarcas = <T>(trabajo: (marcas: IDBObjectStore) => IDBRequest<T>) =>
  con('gesthor-limpieza', 'marcas', { keyPath: 'id' }, trabajo);
const conLista = <T>(trabajo: (listas: IDBObjectStore) => IDBRequest<T>) =>
  con('gesthor-lista', 'listas', undefined, trabajo);

export const marcasGuardadas = (): Promise<unknown[]> => conMarcas((marcas) => marcas.getAll());
export const borrarMarcas = async (): Promise<void> => {
  await conMarcas((marcas) => marcas.clear());
};
export const listaGuardada = (): Promise<unknown> =>
  conLista((listas): IDBRequest<unknown> => listas.get('hoy'));
export const borrarLista = async (): Promise<void> => {
  await conLista((listas) => listas.clear());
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

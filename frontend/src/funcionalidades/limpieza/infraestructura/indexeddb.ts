export const terminar = <T>(pedido: IDBRequest<T>): Promise<T> =>
  new Promise((listo, falla) => {
    pedido.onsuccess = () => {
      listo(pedido.result);
    };
    pedido.onerror = () => {
      falla(pedido.error ?? new Error('IndexedDB'));
    };
  });

/** Una base con un solo almacén. Sin IndexedDB, llena o bloqueada: quien llama sigue como si no hubiera dónde guardar. */
export const crearConBase =
  (nombre: string, almacen: string, opciones?: IDBObjectStoreParameters) =>
  async <T>(trabajo: (base: IDBDatabase) => Promise<T>, siFalla: T): Promise<T> => {
    try {
      const pedido = indexedDB.open(nombre, 1);
      pedido.onupgradeneeded = () => {
        pedido.result.createObjectStore(almacen, opciones);
      };
      const base = await terminar(pedido);
      try {
        return await trabajo(base);
      } finally {
        base.close();
      }
    } catch {
      return siFalla;
    }
  };

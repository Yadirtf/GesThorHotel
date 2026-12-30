import { z } from 'zod';

import type { AlmacenLista } from '../aplicacion/puertos/almacen-lista';
import { esquemaMisTareas } from './esquemas-limpieza';
import { crearConBase, terminar } from './indexeddb';

const LISTAS = 'listas';
const UNICA = 'hoy';
/** Aparte de las marcas: cambiar esta base no puede dejar sin abrir lo que falta por enviar. */
const conBase = crearConBase('gesthor-lista', LISTAS);

/** Pudo escribirla otra versión de la app: si no encaja, es como si no hubiera. */
const esquemaLista = z.object({
  sedeId: z.uuid(),
  miembroId: z.uuid(),
  cuenta: z.string(),
  sede: z.string(),
  leidaEn: z.number(),
  datos: esquemaMisTareas,
});

/** La lista de hoy en IndexedDB (#104). */
export const crearAlmacenListaIndexedDb = (): AlmacenLista => ({
  leer: () =>
    conBase(async (base) => {
      const guardada: unknown = await terminar(
        base.transaction(LISTAS).objectStore(LISTAS).get(UNICA),
      );
      return esquemaLista.safeParse(guardada).data ?? null;
    }, null),
  guardar: (lista) =>
    conBase(async (base) => {
      const listas = base.transaction(LISTAS, 'readwrite').objectStore(LISTAS);
      if (lista) await terminar(listas.put(lista, UNICA));
      else await terminar(listas.delete(UNICA));
    }, undefined),
});

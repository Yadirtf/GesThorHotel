import { fechaEn } from '@gesthor/dominio';

import { conMarca, esDe, type ListaGuardada, paraGuardar } from '../dominio/lista-guardada';
import type { Marca, Quien } from '../dominio/marcas';
import type { AlmacenLista } from './puertos/almacen-lista';

export interface ListaDelDia {
  /** Solo la de hoy: con la de ayer se limpiaría lo que ya no toca. undefined hasta que se lee; null si no hay. */
  readonly ver: () => ListaGuardada | null | undefined;
  readonly suscribir: (alCambiar: () => void) => () => void;
  /** Lee la guardada y borra la de otro día. */
  readonly revisar: () => Promise<void>;
  readonly guardar: (lista: ListaGuardada) => Promise<void>;
  /** Una marca que ya llegó a la API. */
  readonly anotar: (marca: Marca) => Promise<void>;
  /** Borra la que no sea de esa persona en esa sede; con null, la que haya. */
  readonly conservarSolo: (quien: Quien | null) => Promise<void>;
}

export function crearListaDelDia(almacen: AlmacenLista, ahora: () => Date): ListaDelDia {
  const oyentes = new Set<() => void>();
  let actual: ListaGuardada | null | undefined;
  const fijar = (nueva: ListaGuardada | null) => {
    if (nueva === actual) return;
    actual = nueva;
    for (const avisar of oyentes) avisar();
  };
  const leer = async () => actual ?? (await almacen.leer());
  const escribir = async (lista: ListaGuardada | null) => {
    fijar(lista);
    await almacen.guardar(lista);
  };
  // En orden: guardar y borrar casi a la vez no puede dejar la de quien ya salió.
  let ultimo: Promise<unknown> = Promise.resolve();
  const enFila = (trabajo: () => Promise<void>): Promise<void> => {
    const este = ultimo.then(trabajo);
    ultimo = este.catch(() => undefined);
    return este;
  };
  return {
    ver: () => actual,
    suscribir: (alCambiar) => {
      oyentes.add(alCambiar);
      return () => {
        oyentes.delete(alCambiar);
      };
    },
    revisar: () =>
      enFila(async () => {
        const lista = await leer();
        if (lista && lista.datos.fecha !== fechaEn(ahora(), 'America/Bogota')) await escribir(null);
        else fijar(lista);
      }),
    guardar: (lista) => enFila(() => escribir(paraGuardar(lista))),
    anotar: (marca) =>
      enFila(async () => {
        const lista = await leer();
        if (lista && esDe(lista, marca)) await escribir(conMarca(lista, marca));
      }),
    conservarSolo: (quien) =>
      enFila(async () => {
        const lista = await leer();
        if (lista && !esDe(lista, quien)) await escribir(null);
      }),
  };
}

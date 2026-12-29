import { type CambioDeFila, type Marca, vigentes } from '../dominio/marcas';
import type { AlmacenMarcas } from './puertos/almacen-marcas';

export interface EstadoCola {
  readonly marcas: readonly Marca[];
  readonly enviando: boolean;
  /** Por qué no salió la última vez; null si no falta nada por esa causa. */
  readonly corte: 'sin-conexion' | 'servicio' | null;
  /** Las que por fin llegaron después de un corte, para contarlo una vez. */
  readonly llegaron: readonly Marca[];
  /** Cambia cuando alguien pide enviar ya. */
  readonly pedidos: number;
}

/** Lo que se ve, con quienes esperan que cambie. */
function crearVista() {
  const oyentes = new Set<() => void>();
  let estado: EstadoCola = {
    ...{ marcas: [], enviando: false, corte: null },
    ...{ llegaron: [], pedidos: 0 },
  };
  const fijar = (cambio: Partial<EstadoCola>) => {
    estado = { ...estado, ...cambio };
    for (const avisar of oyentes) avisar();
  };
  return {
    fijar,
    ver: () => estado,
    suscribir: (alCambiar: () => void) => {
      oyentes.add(alCambiar);
      return () => {
        oyentes.delete(alCambiar);
      };
    },
    mostrar: ({ quitar, poner }: CambioDeFila) => {
      const ids = quitar.map((m) => m.id);
      const otras = estado.marcas.filter((m) => !ids.includes(m.id) && m.id !== poner?.id);
      fijar({ marcas: poner ? [...otras, poner].sort((a, b) => a.orden - b.orden) : otras });
    },
  };
}

/** Lo que se ve y lo guardado, juntos: se muestra de una vez y se guarda en orden, detrás. */
export function crearFila(almacen: AlmacenMarcas, ahora: () => number) {
  const { mostrar, ...vista } = crearVista();
  let escrituras: Promise<unknown> = Promise.resolve();
  let enCamino = 0;
  const enOrden = <T>(trabajo: () => Promise<T>): Promise<T> => {
    const turno = escrituras.then(trabajo);
    escrituras = turno;
    return turno;
  };
  const guardar = async <T>(cambio: CambioDeFila, trabajo: () => Promise<T>): Promise<T> => {
    mostrar(cambio);
    enCamino += 1;
    try {
      return await enOrden(trabajo);
    } finally {
      enCamino -= 1;
    }
  };
  return {
    ...vista,
    /** Otra pestaña pudo marcar o enviar. Si algo de aquí se está guardando, lo que se ve ya es más nuevo. */
    cargar: () =>
      enOrden(async () => {
        const leidas = await almacen.leer();
        if (!leidas || enCamino > 0) return;
        const quedan = vigentes(leidas, ahora());
        vista.fijar({ marcas: quedan });
        const viejas = leidas.filter((m) => !quedan.includes(m)).map((m) => m.id);
        if (viejas.length > 0) await almacen.cambiar(viejas, null);
      }),
    aplicar: (cambio: CambioDeFila): Promise<boolean> =>
      guardar(cambio, () =>
        almacen.cambiar(
          cambio.quitar.map((m) => m.id),
          cambio.poner,
        ),
      ),
    /** false: otra pestaña ya la envió o la quitó, y aquí tampoco queda. Si no se puede saber, se envía: repetirla no daña. */
    intentar: async (marca: Marca): Promise<boolean> => {
      const sigue = await guardar({ quitar: [], poner: marca }, () => almacen.intentar(marca));
      if (sigue === false) mostrar({ quitar: [marca], poner: null });
      return sigue !== false;
    },
    /** true si se quitó antes de salir. */
    retirar: async (marca: Marca): Promise<boolean> =>
      (await guardar({ quitar: [marca], poner: null }, () => almacen.retirar(marca.id))) === true,
  };
}

export type Fila = ReturnType<typeof crearFila>;

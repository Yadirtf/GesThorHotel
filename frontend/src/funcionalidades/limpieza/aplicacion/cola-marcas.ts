import { exito } from '@gesthor/dominio';

import type { Respuesta } from '../dominio/estado-limpieza';
import { encolar, type Marca, type NuevaMarca, porEnviar, type Quien } from '../dominio/marcas';
import { crearEnviarTodas, type Envio } from './enviar-marcas';
import { crearFila, type EstadoCola } from './fila-marcas';
import type { AlmacenMarcas } from './puertos/almacen-marcas';

export interface ColaMarcas {
  readonly ver: () => EstadoCola;
  readonly suscribir: (alCambiar: () => void) => () => void;
  readonly cargar: () => Promise<void>;
  /** Guarda primero en el celular. Si no se puede, la manda de una vez y dice cómo le fue. */
  readonly marcar: (nueva: NuevaMarca) => Respuesta<undefined>;
  readonly enviar: (envio: Envio) => Promise<void>;
  readonly entendido: (marcas: readonly Marca[]) => Promise<void>;
  readonly olvidarLlegadas: () => void;
  /** Se va quien estaba: lo que le pasó a sus envíos no se le cuenta a quien sigue. */
  readonly soltar: () => void;
  readonly pedirEnvio: () => void;
  /** Se marca sin sesión, así que aún no se intenta enviar: cuando salga, se le cuenta que llegó. */
  readonly sinSesion: (corte: NonNullable<EstadoCola['corte']>) => void;
}

interface Partes {
  readonly almacen: AlmacenMarcas;
  readonly mandar: (marca: Marca) => Respuesta<undefined>;
  /** Si lo que se envíe ahora sale con esa persona y esa sede. */
  readonly esDeAhora: (quien: Quien) => boolean;
  readonly ahora: () => number;
  readonly nuevoId: () => string;
}

/** Lo marcado que falta por enviar (#104). Vive fuera de las pantallas: sigue aunque se cambie de una a otra. */
export function crearColaMarcas(partes: Partes): ColaMarcas {
  const { almacen, mandar, esDeAhora, ahora, nuevoId } = partes;
  const fila = crearFila(almacen, ahora);
  const { ver, fijar, aplicar } = fila;

  let siguiente: Envio | null = null;

  const enviarTodas = crearEnviarTodas(fila, mandar, esDeAhora);

  return {
    ver,
    suscribir: fila.suscribir,
    cargar: fila.cargar,
    marcar: async (nueva) => {
      const con = { id: nuevoId(), ahora: ahora() };
      let cambio = encolar(ver().marcas, nueva, con);
      fijar({ llegaron: [] });
      const [previa] = cambio.poner ? [] : porEnviar(cambio.quitar);
      if (previa) {
        await aplicar({ quitar: cambio.quitar.filter((m) => m !== previa), poner: null });
        if (await fila.retirar(previa)) return exito(undefined);
        // Otra pestaña ya la envió: deshacerla también se envía.
        cambio = encolar([{ ...previa, intentada: true }], nueva, con);
      }
      const { poner } = cambio;
      if (!poner || (await aplicar({ quitar: previa ? [] : cambio.quitar, poner }))) {
        return exito(undefined);
      }
      await aplicar({ quitar: [poner], poner: null });
      return mandar(poner);
    },
    enviar: async (envio) => {
      siguiente = envio;
      if (ver().enviando) return;
      fijar({ enviando: true });
      try {
        // Lo que se pida mientras tanto no espera a la próxima vuelta, salvo que no haya cómo enviar.
        while (siguiente) {
          const este: Envio = siguiente;
          siguiente = null;
          await almacen.enTurno(() => enviarTodas(este));
          if (!este.senal.aborted && ver().corte) break;
        }
      } finally {
        siguiente = null;
        fijar({ enviando: false });
      }
    },
    entendido: async (marcas) => {
      await aplicar({ quitar: marcas, poner: null });
    },
    olvidarLlegadas: () => {
      fijar({ llegaron: [] });
    },
    soltar: () => {
      fijar({ llegaron: [], corte: null });
    },
    pedirEnvio: () => {
      fijar({ pedidos: ver().pedidos + 1 });
    },
    sinSesion: (corte) => {
      fijar({ corte });
    },
  };
}

import { fallo, type Resultado } from '@gesthor/dominio';

import type { AlmacenVisita } from './almacen-visita';
import type { ErrorHttp } from './error-http';
import type { ClienteHttp } from './puerto-cliente-http';
import { type AlmacenSedeActiva, crearAlmacenSedeActiva } from './sede-activa';

/** Son de quien mira y no del hotel: van siempre con su propia sesión, también durante la visita. */
const esPropia = (ruta: string): boolean =>
  ruta === '/api/v1/sesion' ||
  ruta.startsWith('/api/v1/sesion/') ||
  ruta === '/api/v1/consola/soporte/cierre';

const NO_PERMITIDO: ErrorHttp = {
  tipo: 'respuesta',
  estado: 403,
  cuerpo: {
    estado: 403,
    codigo: 'soporte.no_permitido',
    mensaje: 'Dando soporte solo se puede mirar',
  },
};

export interface OpcionesClienteConVisita {
  /** Lleva el token de la sesión. */
  readonly propio: ClienteHttp;
  /** Lleva el token de soporte. */
  readonly delHotel: ClienteHttp;
  readonly visita: AlmacenVisita;
}

/**
 * Durante una visita de soporte (#118) todo se lee del hotel que se mira, y nada que escriba sale a la red. La API también
 * lo rechaza: aquí se evita el viaje y se avisa siempre igual, sin que cada pantalla lo sepa.
 */
export function crearClienteConVisita({
  propio,
  delHotel,
  visita,
}: OpcionesClienteConVisita): ClienteHttp {
  const conLaPropia = (ruta: string) => visita.leer() === null || esPropia(ruta);

  async function leer<T>(
    pedir: () => Promise<Resultado<T, ErrorHttp>>,
  ): Promise<Resultado<T, ErrorHttp>> {
    const token = visita.leer();
    const r = await pedir();
    const rechazada = !r.ok && r.error.tipo === 'respuesta' && r.error.estado === 401;
    // Una respuesta tardía de la visita anterior no termina la de ahora.
    if (rechazada && visita.leer() === token) visita.avisar('terminada');
    return r;
  }

  const noGuardar = () => {
    visita.avisar('no-permitido');
    return Promise.resolve(fallo(NO_PERMITIDO));
  };

  return {
    obtener: (ruta, ...resto) =>
      conLaPropia(ruta)
        ? propio.obtener(ruta, ...resto)
        : leer(() => delHotel.obtener(ruta, ...resto)),
    enviar: (ruta, ...resto) => (conLaPropia(ruta) ? propio.enviar(ruta, ...resto) : noGuardar()),
    reemplazar: (ruta, ...resto) =>
      conLaPropia(ruta) ? propio.reemplazar(ruta, ...resto) : noGuardar(),
    actualizar: (ruta, ...resto) =>
      conLaPropia(ruta) ? propio.actualizar(ruta, ...resto) : noGuardar(),
    eliminar: (ruta, ...resto) =>
      conLaPropia(ruta) ? propio.eliminar(ruta, ...resto) : noGuardar(),
  };
}

/** La sede que se mira no queda guardada en el equipo ni se mezcla con la propia; cada visita empieza sin ninguna. */
export function crearSedeConVisita(
  propia: AlmacenSedeActiva,
  visita: AlmacenVisita,
): AlmacenSedeActiva {
  let mirada = { token: '', sede: crearAlmacenSedeActiva(null) };
  const vigente = (): AlmacenSedeActiva => {
    const token = visita.leer();
    if (token === null) return propia;
    if (mirada.token !== token) mirada = { token, sede: crearAlmacenSedeActiva(null) };
    return mirada.sede;
  };
  return {
    deAhora: vigente,
    leer: () => vigente().leer(),
    activaDe: (miembroId) => vigente().activaDe(miembroId),
    guardada: (miembroId) => vigente().guardada(miembroId),
    fijar: (miembroId, sedeId) => {
      vigente().fijar(miembroId, sedeId);
    },
  };
}

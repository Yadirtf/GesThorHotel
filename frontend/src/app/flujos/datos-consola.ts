import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, PERFIL } from './app-falsa';
import { BASE, FACTURACION, OFERTA } from './datos-oferta';

export const GUARDAR = 'PUT /api/v1/consola/oferta/borrador';
export const PUBLICAR = 'POST /api/v1/consola/oferta/publicaciones';
const LEER = 'GET /api/v1/consola/oferta';

type Contenido = Pick<typeof OFERTA, 'planes' | 'sueltos'>;
const { numero, publicadaEn, ...CONTENIDO } = OFERTA;
export const PLANES = { esencial: BASE, conFactura: FACTURACION };
export const DESACTUALIZADO = () => error(409, 'oferta.borrador_cambio');

/** La consola con memoria: lo que se guarda se vuelve a leer, y otra pestaña puede cambiarlo. */
export function conConsola(
  inicio: Partial<{ publicada: Contenido | null; borrador: Contenido }> = {},
) {
  const api = {
    revision: 4,
    borrador: CONTENIDO,
    publicada: CONTENIDO as Contenido | null,
    ...inicio,
  };
  const vieja = (cuerpo: unknown) => (cuerpo as { revision: number }).revision !== api.revision;
  const manejadores: Manejadores = {
    ...CON_SESION,
    'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, operador: true }),
    [LEER]: () =>
      exito({
        borrador: { ...api.borrador, revision: api.revision },
        publicada: api.publicada && {
          ...api.publicada,
          numero,
          publicadaEn,
          revision: 1,
        },
      }),
    [GUARDAR]: (cuerpo) => {
      if (vieja(cuerpo)) return DESACTUALIZADO();
      const { planes, sueltos } = cuerpo as Contenido;
      api.borrador = { planes, sueltos };
      api.revision += 1;
      return exito({ revision: api.revision });
    },
    [PUBLICAR]: (cuerpo) => {
      if (vieja(cuerpo)) return DESACTUALIZADO();
      api.publicada = api.borrador;
      return exito({ numero: numero + 1 });
    },
  };
  return { api, manejadores };
}

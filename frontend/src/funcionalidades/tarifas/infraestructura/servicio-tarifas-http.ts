import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioTarifas } from '../aplicacion/puertos/servicio-tarifas';
import type { CambioPrecio } from '../dominio/tarifas';
import {
  aFecha,
  aPlan,
  aPrecio,
  aTemporada,
  convertir,
  enviarPrecio,
  enviarPuestos,
} from './convertir-tarifas';
import { esquemaBase, esquemaTarifas, esquemaTemporada } from './esquemas-tarifas';
import { crearPlanesHttp } from './planes-http';

const TEMPORADA = '/api/v1/temporadas/{temporadaId}';

/** Adaptador HTTP de las tarifas. La sede la pone el cliente en cada petición. */
export function crearServicioTarifasHttp(cliente: ClienteHttp): ServicioTarifas {
  const una = (temporadaId: string) => ({ parametros: { temporadaId } });
  return {
    consultar: () =>
      convertir(cliente.obtener('/api/v1/tarifas', esquemaTarifas), (t) => ({
        hoy: aFecha(t.hoy),
        base: t.base.map(aPrecio),
        temporadas: t.temporadas.map(aTemporada),
        planes: t.planes.map(aPlan),
      })),
    cambiarBase: (cambios: readonly CambioPrecio[]) =>
      convertir(
        cliente.actualizar(
          '/api/v1/tarifas',
          {
            precios: enviarPuestos(cambios),
          },
          esquemaBase,
        ),
        (r) => r.base.map(aPrecio),
      ),
    crearTemporada: ({ precios, ...datos }) =>
      convertir(
        cliente.enviar(
          '/api/v1/temporadas',
          { ...datos, precios: enviarPuestos(precios) },
          esquemaTemporada,
        ),
        aTemporada,
      ),
    editarTemporada: (id, { precios, ...cambios }) =>
      convertir(
        cliente.actualizar(
          TEMPORADA,
          {
            ...cambios,
            ...(precios ? { precios: precios.map(enviarPrecio) } : {}),
          },
          esquemaTemporada,
          una(id),
        ),
        aTemporada,
      ),
    eliminarTemporada: (id) => convertir(cliente.eliminar(TEMPORADA, una(id)), () => undefined),
    ...crearPlanesHttp(cliente),
  };
}

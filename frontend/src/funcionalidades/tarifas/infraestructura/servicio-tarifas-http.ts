import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { Dinero, exito, fallo, type Fecha, leerFecha, type Resultado } from '@gesthor/dominio';

import type { ServicioTarifas } from '../aplicacion/puertos/servicio-tarifas';
import type { CambioPrecio, ErrorTarifas, PrecioDeTipo, Temporada } from '../dominio/tarifas';
import {
  esquemaBase,
  esquemaTarifas,
  esquemaTemporada,
  type PrecioApi,
  type TemporadaApi,
} from './esquemas-tarifas';
import { traducirErrorTarifas } from './traducir-error-tarifas';

/** Una fecha o un monto que no se entienden: la respuesta entera se descarta, nunca se muestra a medias. */
class RespuestaIlegible extends Error {}

const aFecha = (texto: string): Fecha => {
  const fecha = leerFecha(texto);
  if (!fecha) throw new RespuestaIlegible();
  return fecha;
};
const aPrecio = ({ tipoId, precio }: PrecioApi): PrecioDeTipo => {
  const monto = Dinero.deTextoNoNegativo(precio);
  if (!monto.ok) throw new RespuestaIlegible();
  return { tipoId, precio: monto.valor };
};
const aTemporada = ({ desde, hasta, precios, ...resto }: TemporadaApi): Temporada => ({
  ...resto,
  desde: aFecha(desde),
  hasta: aFecha(hasta),
  precios: precios.map(aPrecio),
});

/** Los montos viajan como texto exacto, nunca como number. */
const enviarPrecios = (precios: readonly PrecioDeTipo[]) =>
  precios.map(({ tipoId, precio }) => ({ tipoId, precio: precio.aTexto() }));

async function convertir<A, T>(
  respuesta: Promise<Resultado<A, ErrorHttp>>,
  leer: (valor: A) => T,
): Promise<Resultado<T, ErrorTarifas>> {
  const r = await respuesta;
  if (!r.ok) return fallo(traducirErrorTarifas(r.error));
  try {
    return exito(leer(r.valor));
  } catch (causa) {
    if (causa instanceof RespuestaIlegible) return fallo({ tipo: 'inesperado' });
    throw causa;
  }
}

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
      })),
    cambiarBase: (cambios: readonly CambioPrecio[]) =>
      convertir(
        cliente.actualizar(
          '/api/v1/tarifas',
          {
            precios: enviarPrecios(
              cambios.flatMap(({ tipoId, precio }) => (precio ? [{ tipoId, precio }] : [])),
            ),
          },
          esquemaBase,
        ),
        (r) => r.base.map(aPrecio),
      ),
    crearTemporada: ({ precios, ...datos }) =>
      convertir(
        cliente.enviar(
          '/api/v1/temporadas',
          { ...datos, precios: enviarPrecios(precios) },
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
            ...(precios
              ? {
                  precios: precios.map(({ tipoId, precio }) => ({
                    tipoId,
                    precio: precio?.aTexto() ?? null,
                  })),
                }
              : {}),
          },
          esquemaTemporada,
          una(id),
        ),
        aTemporada,
      ),
    eliminarTemporada: (id) => convertir(cliente.eliminar(TEMPORADA, una(id)), () => undefined),
  };
}

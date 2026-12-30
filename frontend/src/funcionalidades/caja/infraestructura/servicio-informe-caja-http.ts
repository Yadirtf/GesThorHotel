import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ErrorInforme } from '@/compartido/dominio/informe';
import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import { aErrorInforme } from '@/compartido/infraestructura/http/error-informe';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';

import type { ServicioInformeCaja } from '../aplicacion/puertos/servicio-informe-caja';
import { DatoIlegible } from './leer-caja';
import {
  aCajas,
  aDetalle,
  aInformeCaja,
  esquemaCajas,
  esquemaDetalle,
  esquemaInformeCaja,
} from './leer-informe-caja';

async function leer<Crudo, Leido>(
  respuesta: Promise<Resultado<Crudo, ErrorHttp>>,
  aDominio: (crudo: Crudo) => Leido,
): Promise<Resultado<Leido, ErrorInforme>> {
  const r = await respuesta;
  if (!r.ok) return fallo(aErrorInforme(r.error));
  try {
    return exito(aDominio(r.valor));
  } catch (error) {
    if (error instanceof DatoIlegible) return fallo('inesperado');
    throw error;
  }
}

const RUTA = '/api/v1/informes/caja';

export const crearServicioInformeCajaHttp = (cliente: ClienteHttp): ServicioInformeCaja => ({
  resumen: ({ desde, hasta }) =>
    leer(cliente.obtener(RUTA, esquemaInformeCaja, { consulta: { desde, hasta } }), aInformeCaja),
  cajas: ({ desde, hasta }, cursor) =>
    leer(
      cliente.obtener(`${RUTA}/turnos`, esquemaCajas, {
        consulta: { desde, hasta, ...(cursor === undefined ? {} : { cursor }) },
      }),
      aCajas,
    ),
  caja: (turnoId) =>
    leer(
      cliente.obtener(`${RUTA}/turnos/{turnoId}`, esquemaDetalle, { parametros: { turnoId } }),
      aDetalle,
    ),
});

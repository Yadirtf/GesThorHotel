import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioTarifas } from '../aplicacion/puertos/servicio-tarifas';
import { aPlan, convertir } from './convertir-tarifas';
import { esquemaConvenio, esquemaPlan } from './esquemas-tarifas';

const PLANES = '/api/v1/planes';
const CONVENIO = '/api/v1/convenios/{companiaId}';

export const crearPlanesHttp = (
  cliente: ClienteHttp,
): Pick<
  ServicioTarifas,
  'crearPlan' | 'ajustarPlan' | 'archivarPlan' | 'convenioDe' | 'cambiarConvenio'
> => ({
  crearPlan: ({ suplemento, ...plan }) =>
    convertir(
      cliente.enviar(PLANES, { ...plan, suplemento: suplemento?.aTexto() ?? null }, esquemaPlan),
      aPlan,
    ),
  ajustarPlan: (planId, { suplemento, descuento }) =>
    convertir(
      cliente.actualizar(
        `${PLANES}/{planId}`,
        { suplemento: suplemento?.aTexto() ?? null, descuento },
        esquemaPlan,
        { parametros: { planId } },
      ),
      aPlan,
    ),
  archivarPlan: (planId) =>
    convertir(
      cliente.enviar(`${PLANES}/{planId}/archivar`, undefined, z.undefined(), {
        parametros: { planId },
      }),
      () => undefined,
    ),
  convenioDe: (companiaId) =>
    convertir(
      cliente.obtener(CONVENIO, esquemaConvenio, { parametros: { companiaId } }),
      ({ plan }) => plan && aPlan(plan),
    ),
  cambiarConvenio: (companiaId, planId) =>
    convertir(
      cliente.reemplazar(CONVENIO, { planId }, esquemaConvenio, { parametros: { companiaId } }),
      ({ plan }) => plan && aPlan(plan),
    ),
});

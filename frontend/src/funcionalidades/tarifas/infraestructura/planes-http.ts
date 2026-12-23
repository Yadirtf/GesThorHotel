import { z } from 'zod';

import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';

import type { ServicioTarifas } from '../aplicacion/puertos/servicio-tarifas';
import { aPlan, convertir } from './convertir-tarifas';
import { esquemaPlan } from './esquemas-tarifas';

const PLANES = '/api/v1/planes';

export const crearPlanesHttp = (
  cliente: ClienteHttp,
): Pick<ServicioTarifas, 'crearPlan' | 'ajustarPlan' | 'archivarPlan'> => ({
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
});

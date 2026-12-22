import { fallo } from '@gesthor/dominio';

import {
  dePoliticasElegidas,
  type PoliticasElegidas,
  type PoliticasVigentes,
  type Respuesta,
  validarPoliticas,
} from '../dominio/politicas';
import type { ServicioPoliticas } from './puertos/servicio-politicas';

export interface CasosPoliticas extends Pick<ServicioPoliticas, 'consultar'> {
  readonly guardar: (version: number, elegidas: PoliticasElegidas) => Respuesta<PoliticasVigentes>;
}

export function crearCasosPoliticas(servicio: ServicioPoliticas): CasosPoliticas {
  return {
    consultar: servicio.consultar,
    async guardar(version, elegidas) {
      const campos = validarPoliticas(elegidas);
      if (Object.keys(campos).length > 0) return fallo({ tipo: 'datos', campos });
      const r = await servicio.guardar({ ...dePoliticasElegidas(elegidas), version });
      if (r.ok || r.error.tipo !== 'version-vieja') return r;
      // Se decide de nuevo con las de ahora a la vista: guardar a ciegas borraría lo que hizo otra persona.
      const ahora = await servicio.consultar();
      return ahora.ok ? fallo({ tipo: 'cambio-otro', ahora: ahora.valor }) : ahora;
    },
  };
}

import { exito, type Resultado } from '@gesthor/dominio';

import { sedeInicial, type ErrorAcceso, type MiAcceso } from '../dominio/acceso';
import type { PreferenciaSede, ServicioAcceso } from './puertos/servicio-acceso';

/** Lo que sabe la app de quien entró: sus sedes y en cuál trabaja ahora (null: debe elegir). */
export interface AccesoCargado {
  readonly acceso: MiAcceso;
  readonly sedeActiva: string | null;
}

export interface CasosAcceso {
  readonly cargar: (empresaId: string) => Promise<Resultado<AccesoCargado, ErrorAcceso>>;
  /** Cambia de sede: vale desde la siguiente petición. Solo acepta una de sus sedes. */
  readonly elegir: (empresaId: string, acceso: MiAcceso, sedeId: string) => boolean;
}

export function crearCasosAcceso(
  servicio: ServicioAcceso,
  preferencia: PreferenciaSede,
): CasosAcceso {
  return {
    async cargar(empresaId) {
      const respuesta = await servicio.consultar();
      if (!respuesta.ok) return respuesta;
      // Al volver a consultar (foco, otra pestaña) se mantiene la sede en la que ya trabaja esta pestaña.
      const { sedes } = respuesta.valor;
      const sedeActiva =
        sedeInicial(sedes, preferencia.leer()) ??
        sedeInicial(sedes, preferencia.guardada(empresaId));
      // Se fija antes de devolver: las consultas que dependen de la sede salen ya con la cabecera correcta.
      preferencia.fijar(empresaId, sedeActiva);
      return exito({ acceso: respuesta.valor, sedeActiva });
    },
    elegir(empresaId, acceso, sedeId) {
      if (!acceso.sedes.some((s) => s.sedeId === sedeId)) return false;
      preferencia.fijar(empresaId, sedeId);
      return true;
    },
  };
}

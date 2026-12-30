import { exito, type Resultado } from '@gesthor/dominio';

import { sedeInicial, type ErrorAcceso, type MiAcceso } from '../dominio/acceso';
import type { PreferenciaSede, ServicioAcceso } from './puertos/servicio-acceso';

/** Lo que sabe la app de quien entró: sus sedes y en cuál trabaja ahora (null: debe elegir). */
export interface AccesoCargado {
  readonly acceso: MiAcceso;
  readonly sedeActiva: string | null;
}

export interface CasosAcceso {
  readonly cargar: () => Promise<Resultado<AccesoCargado, ErrorAcceso>>;
  /** Cambia de sede: vale desde la siguiente petición. Solo acepta una de sus sedes. */
  readonly elegir: (acceso: MiAcceso, sedeId: string) => boolean;
}

export function crearCasosAcceso(
  servicio: ServicioAcceso,
  preferencia: PreferenciaSede,
): CasosAcceso {
  return {
    async cargar() {
      const deAhora = preferencia.deAhora();
      const respuesta = await servicio.consultar();
      if (!respuesta.ok) return respuesta;
      const { miembroId, sedes } = respuesta.valor;
      if (miembroId === null) return exito({ acceso: respuesta.valor, sedeActiva: null });
      // Al volver a consultar (foco, otra pestaña) se mantiene la sede en la que ya trabaja esta pestaña.
      const sedeActiva =
        sedeInicial(sedes, deAhora.activaDe(miembroId)) ??
        sedeInicial(sedes, deAhora.guardada(miembroId));
      // Se fija antes de devolver: las consultas que dependen de la sede salen ya con la cabecera correcta.
      deAhora.fijar(miembroId, sedeActiva);
      return exito({ acceso: respuesta.valor, sedeActiva });
    },
    elegir(acceso, sedeId) {
      if (acceso.miembroId === null || !acceso.sedes.some((s) => s.sedeId === sedeId)) return false;
      preferencia.fijar(acceso.miembroId, sedeId);
      return true;
    },
  };
}

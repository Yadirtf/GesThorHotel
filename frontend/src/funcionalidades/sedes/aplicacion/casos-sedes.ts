import { fallo, type Resultado } from '@gesthor/dominio';

import type { CambiosSede, DatosSede, ErrorSedes, NuevaSede, Sede } from '../dominio/sede';
import { cambiosDe, validarDatosSede } from '../dominio/validar-sede';
import type { ServicioSedes } from './puertos/servicio-sedes';

export interface CasosSedes {
  readonly listar: ServicioSedes['listar'];
  readonly crear: (sede: NuevaSede) => Promise<Resultado<Sede, ErrorSedes>>;
  /** Guarda solo lo que cambió; sin cambios no llama a la API y devuelve la sede tal cual. */
  readonly editar: (sede: Sede, datos: DatosSede) => Promise<Resultado<Sede, ErrorSedes>>;
  readonly cambiarEstado: ServicioSedes['cambiarEstado'];
}

/** Casos de las sedes: la API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosSedes(servicio: ServicioSedes): CasosSedes {
  return {
    listar: servicio.listar,
    cambiarEstado: servicio.cambiarEstado,
    async crear(sede) {
      const validada = validarDatosSede(sede);
      if (!validada.ok) return fallo({ tipo: 'datos', campos: validada.error });
      const { nombre, municipioCodigo, rnt } = validada.valor;
      return servicio.crear({ sedeId: sede.sedeId, nombre, municipioCodigo, rnt: rnt || null });
    },
    async editar(sede, datos) {
      const validada = validarDatosSede(datos);
      if (!validada.ok) return fallo({ tipo: 'datos', campos: validada.error });
      const cambios: CambiosSede = cambiosDe(sede, validada.valor);
      if (Object.keys(cambios).length === 0) return { ok: true, valor: sede };
      return servicio.editar(sede.sedeId, cambios);
    },
  };
}

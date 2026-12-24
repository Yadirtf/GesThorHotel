import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { nocheDe } from '../../../compartido/dominio/noche-de-hotel';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import {
  ESTA_LIMPIA,
  ESTADO_INICIAL,
  type EstadoDelDia,
  PERMISO_PARA,
} from '../dominio/estado-del-dia';
import type { HabitacionRetenida, RepositorioEstados } from './puertos/estados-del-dia';

export interface CambioDeEstado {
  readonly estado: EstadoDelDia;
  /** El que la persona veía al decidir: si ya es otro, decide de nuevo. */
  readonly estadoVisto: EstadoDelDia;
}

/** Quien confirma que sigue limpia responde por ella: así se entrega una que alguien usó después de limpiarla (#98). */
const esDeOtroDia = ({ estado, marcadaEn }: HabitacionRetenida, ahora: Date): boolean =>
  estado !== null &&
  ESTA_LIMPIA.includes(estado) &&
  (marcadaEn === null || nocheDe(marcadaEn) < nocheDe(ahora));

/** Marcar una habitación (#81). El permiso depende de cómo quede: recepción no inspecciona. */
export class CambiarEstadoDelDia {
  constructor(
    private readonly estados: RepositorioEstados,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    habitacionId: string,
    { estado, estadoVisto }: CambioDeEstado,
  ): Promise<Resultado<void, ErrorInventario>> {
    if (!solicitante.acceso.permisos.includes(PERMISO_PARA[estado])) {
      return fallo(errorInventario('habitacion.estado_sin_permiso'));
    }
    return this.estados.cambiar(contextoDe(solicitante), habitacionId, async (c, actual) => {
      if (!actual) return fallo(errorInventario('habitacion.no_encontrada'));
      if (actual.inventario !== 'activa') return fallo(errorInventario('habitacion.inactiva'));
      const anterior = actual.estado ?? ESTADO_INICIAL;
      // Un reintento, o dos personas que marcan lo mismo: ya quedó como querían.
      if (anterior === estado) {
        const ahora = this.reloj.ahora();
        if (estadoVisto === estado && esDeOtroDia(actual, ahora)) {
          await c.guardar(estado);
          await c.registrar({
            tipo: 'habitaciones.limpieza-confirmada',
            ocurridoEn: ahora,
            carga: { habitacionId, numero: actual.numero, estado },
          });
        }
        return exito(undefined);
      }
      if (anterior !== estadoVisto) return fallo(errorInventario('habitacion.estado_cambio'));
      await c.guardar(estado);
      await c.registrar({
        tipo: 'habitaciones.estado-cambiado',
        ocurridoEn: this.reloj.ahora(),
        carga: { habitacionId, numero: actual.numero, anterior, nuevo: estado },
      });
      return exito(undefined);
    });
  }
}

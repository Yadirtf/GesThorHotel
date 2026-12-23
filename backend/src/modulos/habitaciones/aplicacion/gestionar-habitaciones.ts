import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import type { DatosHabitacion, EstadoHabitacion, Habitacion } from '../dominio/inventario';
import { type Lote, validarCambiosHabitacion, validarLote } from '../dominio/politica-habitaciones';
import type { CambiosInventario, RepositorioInventario } from './puertos/inventario';

/**
 * Habitaciones de la sede activa (#65). Cada cambio corre con el inventario de la sede bloqueado y deja un evento
 * para la auditoría (#67); un cambio que no cambia nada no deja ninguno.
 */
export class GestionarHabitaciones {
  constructor(
    private readonly inventario: RepositorioInventario,
    private readonly reloj: Reloj,
  ) {}

  /** Todas o ninguna, con su piso si es nuevo. Repetir el mismo lote responde igual sin crear nada. */
  agregar(
    solicitante: Solicitante,
    lote: Lote,
  ): Promise<Resultado<readonly Habitacion[], ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, actual) => {
      const valido = validarLote(lote, actual);
      if (!valido.ok) return valido;
      const { pisoNuevo, habitaciones, repetido } = valido.valor;
      if (repetido) return exito(habitaciones);
      if (pisoNuevo) {
        await c.crearPisos([pisoNuevo]);
        await c.registrar(this.evento('piso-creado', { pisoId: pisoNuevo.pisoId }));
      }
      await c.crearHabitaciones(habitaciones);
      await c.registrar(
        this.evento('creadas', {
          tipoId: lote.tipoId,
          pisoId: lote.piso?.pisoId ?? null,
          habitaciones: habitaciones.map(({ habitacionId, numero }) => ({ habitacionId, numero })),
        }),
      );
      return exito(habitaciones);
    });
  }

  editar(
    solicitante: Solicitante,
    habitacionId: string,
    cambios: Partial<DatosHabitacion>,
  ): Promise<Resultado<Habitacion, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, actual) => {
      const previa = actual.habitaciones.find((h) => h.habitacionId === habitacionId);
      if (!previa) return fallo(errorInventario('habitacion.no_encontrada'));
      const valida = validarCambiosHabitacion(previa, cambios, actual);
      if (!valida.ok) return valida;
      const { habitacion, campos } = valida.valor;
      if (campos.length === 0) return exito(previa);
      await c.actualizarHabitacion(habitacion);
      // El número de antes: si cambia, la auditoría (#67) puede decir cuál era.
      await c.registrar(
        this.evento('actualizada', { habitacionId, numero: previa.numero, campos }),
      );
      return exito(habitacion);
    });
  }

  cambiarEstado(
    solicitante: Solicitante,
    habitacionId: string,
    estado: EstadoHabitacion,
  ): Promise<Resultado<void, ErrorInventario>> {
    return this.conHabitacion(solicitante, habitacionId, async (c, { numero, estado: previo }) => {
      if (previo === estado) return;
      await c.cambiarEstado(habitacionId, estado);
      // Nadie la cuidó mientras estuvo por fuera.
      if (estado === 'activa') await c.olvidarLimpieza(habitacionId);
      const hecho = estado === 'activa' ? 'reactivada' : 'desactivada';
      await c.registrar(this.evento(hecho, { habitacionId, numero }));
    });
  }

  /** Para la que se creó por error. Con historia (reservas, #73) la base no deja: se desactiva. */
  eliminar(
    solicitante: Solicitante,
    habitacionId: string,
  ): Promise<Resultado<void, ErrorInventario>> {
    return this.conHabitacion(solicitante, habitacionId, async (c, { numero }) => {
      await c.eliminarHabitacion(habitacionId);
      await c.registrar(this.evento('eliminada', { habitacionId, numero }));
    });
  }

  private conHabitacion(
    solicitante: Solicitante,
    habitacionId: string,
    trabajo: (c: CambiosInventario, habitacion: Habitacion) => Promise<void>,
  ): Promise<Resultado<void, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, { habitaciones }) => {
      const habitacion = habitaciones.find((h) => h.habitacionId === habitacionId);
      if (!habitacion) return fallo(errorInventario('habitacion.no_encontrada'));
      await trabajo(c, habitacion);
      return exito(undefined);
    });
  }

  private evento(hecho: HechoDe<'habitaciones.'>, carga: unknown) {
    return { tipo: `habitaciones.${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}

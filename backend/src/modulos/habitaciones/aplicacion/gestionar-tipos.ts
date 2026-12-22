import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import type { DatosTipo, TipoHabitacion } from '../dominio/inventario';
import {
  validarCambiosTipo,
  validarEliminarTipo,
  validarTipoNuevo,
} from '../dominio/politica-tipos';
import type { RepositorioInventario } from './puertos/inventario';

/** Tipos de habitación de la sede activa. Repetir una creación con el mismo id no crea otro. */
export class GestionarTipos {
  constructor(
    private readonly inventario: RepositorioInventario,
    private readonly reloj: Reloj,
  ) {}

  crear(
    solicitante: Solicitante,
    nuevo: TipoHabitacion,
  ): Promise<Resultado<TipoHabitacion, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, { tipos }) => {
      const valido = validarTipoNuevo(nuevo, tipos);
      if (!valido.ok) return valido;
      const { tipo, repetido } = valido.valor;
      if (repetido) return exito(tipo);
      await c.crearTipo(tipo);
      await c.registrar(this.evento('creado', { tipoId: tipo.tipoId }));
      return exito(tipo);
    });
  }

  editar(
    solicitante: Solicitante,
    tipoId: string,
    cambios: Partial<DatosTipo>,
  ): Promise<Resultado<TipoHabitacion, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, { tipos }) => {
      const previo = tipos.find((t) => t.tipoId === tipoId);
      if (!previo) return fallo(errorInventario('tipo_habitacion.no_encontrado'));
      const valido = validarCambiosTipo(previo, cambios, tipos);
      if (!valido.ok) return valido;
      const { tipo, campos } = valido.valor;
      if (campos.length === 0) return exito(previo);
      await c.actualizarTipo(tipo);
      await c.registrar(this.evento('actualizado', { tipoId, campos }));
      return exito(tipo);
    });
  }

  eliminar(solicitante: Solicitante, tipoId: string): Promise<Resultado<void, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, actual) => {
      const tipo = actual.tipos.find((t) => t.tipoId === tipoId);
      if (!tipo) return fallo(errorInventario('tipo_habitacion.no_encontrado'));
      const bloqueo = validarEliminarTipo(tipoId, actual);
      if (bloqueo) return fallo(bloqueo);
      await c.eliminarTipo(tipoId);
      await c.registrar(this.evento('eliminado', { tipoId, nombre: tipo.nombre }));
      return exito(undefined);
    });
  }

  private evento(hecho: HechoDe<'habitaciones.tipo-'>, carga: unknown) {
    return { tipo: `habitaciones.tipo-${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}

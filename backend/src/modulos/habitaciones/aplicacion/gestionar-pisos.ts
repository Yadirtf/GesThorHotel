import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { HechoDe } from '../../../compartido/dominio/tipos-evento';
import { type ErrorInventario, errorInventario } from '../dominio/errores-inventario';
import type { Piso } from '../dominio/inventario';
import { validarEliminarPiso, validarNombrePiso } from '../dominio/politica-pisos';
import type { RepositorioInventario } from './puertos/inventario';

/** Un piso nace con sus primeras habitaciones (GestionarHabitaciones); aquí se renombra o se quita. */
export class GestionarPisos {
  constructor(
    private readonly inventario: RepositorioInventario,
    private readonly reloj: Reloj,
  ) {}

  renombrar(
    solicitante: Solicitante,
    pisoId: string,
    nombre: string,
  ): Promise<Resultado<Piso, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, actual) => {
      const piso = actual.pisos.find((p) => p.pisoId === pisoId);
      if (!piso) return fallo(errorInventario('piso.no_encontrado'));
      const valido = validarNombrePiso(piso, nombre, actual.pisos);
      if (!valido.ok) return valido;
      if (valido.valor === piso.nombre) return exito(piso);
      const final = { pisoId, nombre: valido.valor };
      await c.renombrarPiso(final);
      await c.registrar(this.evento('actualizado', { pisoId, campos: ['nombre'] }));
      return exito(final);
    });
  }

  eliminar(solicitante: Solicitante, pisoId: string): Promise<Resultado<void, ErrorInventario>> {
    return this.inventario.cambiar(contextoDe(solicitante), async (c, actual) => {
      const piso = actual.pisos.find((p) => p.pisoId === pisoId);
      if (!piso) return fallo(errorInventario('piso.no_encontrado'));
      const bloqueo = validarEliminarPiso(pisoId, actual);
      if (bloqueo) return fallo(bloqueo);
      await c.eliminarPiso(pisoId);
      await c.registrar(this.evento('eliminado', { pisoId, nombre: piso.nombre }));
      return exito(undefined);
    });
  }

  private evento(hecho: HechoDe<'habitaciones.piso-'>, carga: unknown) {
    return { tipo: `habitaciones.piso-${hecho}` as const, ocurridoEn: this.reloj.ahora(), carga };
  }
}

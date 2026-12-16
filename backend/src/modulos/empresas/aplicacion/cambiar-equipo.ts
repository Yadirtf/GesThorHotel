import { type Resultado, exito, fallo } from '@gesthor/dominio';
import {
  type AsignacionRol,
  type ErrorEquipo,
  errorEquipo,
  type EstadoMiembro,
} from '../dominio/equipo';
import {
  rolesTrasCambio,
  validarCambioDueno,
  validarCambioEstado,
} from '../dominio/politica-equipo';
import { actorDe, contextoDe, type Solicitante } from './actor-equipo';
import type { RepositorioEquipo } from './puertos/equipo';

/**
 * Cambios del equipo (#61): roles por sede, baja y reactivación, y dueños. Cada uno corre con la empresa
 * bloqueada, aplica la política del dominio y deja un evento en el outbox para la auditoría (#67), sin datos
 * personales: solo ids.
 */
export class CambiarEquipo {
  constructor(
    private readonly equipo: RepositorioEquipo,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  cambiarRoles(
    solicitante: Solicitante,
    miembroId: string,
    nuevos: readonly AsignacionRol[],
  ): Promise<Resultado<readonly AsignacionRol[], ErrorEquipo>> {
    return this.equipo.cambiar(contextoDe(solicitante), async (c) => {
      const objetivo = await c.miembro(miembroId);
      if (!objetivo) return fallo(errorEquipo('equipo.miembro_inexistente'));
      const final = rolesTrasCambio(actorDe(solicitante), objetivo, nuevos, await c.sedes());
      if (!final.ok) return final;
      await c.guardarRoles(miembroId, final.valor);
      await c.registrar(this.evento('empresas.roles-cambiados', { miembroId, roles: final.valor }));
      return exito(final.valor);
    });
  }

  cambiarEstado(
    solicitante: Solicitante,
    miembroId: string,
    estado: EstadoMiembro,
  ): Promise<Resultado<EstadoMiembro, ErrorEquipo>> {
    return this.equipo.cambiar(contextoDe(solicitante), async (c) => {
      const objetivo = await c.miembro(miembroId);
      if (!objetivo) return fallo(errorEquipo('equipo.miembro_inexistente'));
      const valido = validarCambioEstado(
        actorDe(solicitante),
        objetivo,
        estado,
        await c.duenosActivos(),
      );
      if (!valido.ok || objetivo.estado === estado) return valido;
      await c.cambiarEstado(miembroId, estado);
      const tipo =
        estado === 'activo' ? 'empresas.miembro-reactivado' : 'empresas.miembro-desactivado';
      await c.registrar(this.evento(tipo, { miembroId }));
      return valido;
    });
  }

  cambiarDueno(
    solicitante: Solicitante,
    miembroId: string,
    esDueno: boolean,
  ): Promise<Resultado<boolean, ErrorEquipo>> {
    return this.equipo.cambiar(contextoDe(solicitante), async (c) => {
      const objetivo = await c.miembro(miembroId);
      if (!objetivo) return fallo(errorEquipo('equipo.miembro_inexistente'));
      const valido = validarCambioDueno(
        actorDe(solicitante),
        objetivo,
        esDueno,
        await c.duenosActivos(),
      );
      if (!valido.ok || objetivo.esDueno === esDueno) return valido;
      await c.cambiarDueno(miembroId, esDueno);
      // El dueño entra a todas las sedes: sus roles por sede ya no dicen nada y se quitan.
      if (esDueno) await c.guardarRoles(miembroId, []);
      await c.registrar(this.evento('empresas.dueno-cambiado', { miembroId, esDueno }));
      return valido;
    });
  }

  private evento(tipo: string, carga: unknown) {
    return { tipo, ocurridoEn: this.ahora(), carga };
  }
}

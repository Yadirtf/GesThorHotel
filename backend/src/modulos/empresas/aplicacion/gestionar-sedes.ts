import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { actorVigente } from '../dominio/politica-equipo';
import {
  mismaSede,
  validarCambiosSede,
  validarDesactivar,
  validarNuevaSede,
} from '../dominio/politica-sedes';
import {
  type CambiosSede,
  type ErrorSede,
  errorSede,
  type EstadoSede,
  type Sede,
} from '../dominio/sede';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import type { CambiosSedes, RepositorioSedes } from './puertos/sedes';

export interface NuevaSede {
  readonly sedeId: string;
  readonly nombre: string;
  readonly municipioCodigo: string;
  readonly rnt?: string | null;
}

/**
 * Sedes del hotel (#63): solo un dueño (permiso `sedes.gestionar`). Cada cambio corre con la empresa
 * bloqueada, relee al actor y deja un evento con ids (sin datos personales) para la auditoría (#67).
 */
export class GestionarSedes {
  constructor(
    private readonly sedes: RepositorioSedes,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /** Activas primero y luego por nombre, como las muestra la pantalla. */
  async listar(solicitante: Solicitante): Promise<readonly Sede[]> {
    const todas = await this.sedes.listar(contextoDe(solicitante));
    return [...todas].sort(
      (a, b) =>
        Number(a.estado === 'inactiva') - Number(b.estado === 'inactiva') ||
        a.nombre.localeCompare(b.nombre, 'es-CO'),
    );
  }

  /** Idempotente por id: el mismo id con los mismos datos (un reintento) responde igual sin crear otra. */
  crear(solicitante: Solicitante, nueva: NuevaSede): Promise<Resultado<Sede, ErrorSede>> {
    return this.cambiar(solicitante, async (c, existentes) => {
      const datos = validarNuevaSede(
        nueva,
        existentes.filter((s) => s.sedeId !== nueva.sedeId),
      );
      if (!datos.ok) return datos;
      const previa = existentes.find((s) => s.sedeId === nueva.sedeId);
      if (previa)
        return mismaSede(previa, datos.valor) ? exito(previa) : fallo(errorSede('sede.id_en_uso'));
      await c.crear(nueva.sedeId, datos.valor);
      await c.registrar(this.evento('empresas.sede-creada', { sedeId: nueva.sedeId }));
      return exito({ sedeId: nueva.sedeId, ...datos.valor, estado: 'activa' as const });
    });
  }

  editar(
    solicitante: Solicitante,
    sedeId: string,
    cambios: CambiosSede,
  ): Promise<Resultado<Sede, ErrorSede>> {
    return this.cambiar(solicitante, async (c, existentes) => {
      const sede = existentes.find((s) => s.sedeId === sedeId);
      if (!sede) return fallo(errorSede('sede.no_encontrada'));
      const final = validarCambiosSede(sede, cambios, existentes);
      if (!final.ok) return final;
      const campos = Object.keys(final.valor);
      if (campos.length === 0) return exito(sede);
      await c.actualizar(sedeId, final.valor);
      await c.registrar(this.evento('empresas.sede-actualizada', { sedeId, campos }));
      return exito({ ...sede, ...final.valor });
    });
  }

  /** Repetir el mismo estado no cambia nada ni deja evento. */
  cambiarEstado(
    solicitante: Solicitante,
    sedeId: string,
    estado: EstadoSede,
  ): Promise<Resultado<EstadoSede, ErrorSede>> {
    return this.cambiar(solicitante, async (c, existentes) => {
      const sede = existentes.find((s) => s.sedeId === sedeId);
      if (!sede) return fallo(errorSede('sede.no_encontrada'));
      if (sede.estado === estado) return exito(estado);
      if (estado === 'inactiva') {
        const bloqueo = validarDesactivar(sede, existentes);
        if (bloqueo) return fallo(bloqueo);
        // Quien la acepte quedaría con un rol que no le deja entrar: primero se anulan.
        if (await c.conInvitacionesPendientes(sedeId)) {
          return fallo(errorSede('sede.invitaciones_pendientes'));
        }
      }
      await c.cambiarEstado(sedeId, estado);
      const tipo = estado === 'activa' ? 'empresas.sede-reactivada' : 'empresas.sede-desactivada';
      await c.registrar(this.evento(tipo, { sedeId }));
      return exito(estado);
    });
  }

  /** Con la empresa bloqueada, el actor releído (si dejó de ser dueño, no sigue) y todas las sedes. */
  private cambiar<T>(
    solicitante: Solicitante,
    trabajo: (c: CambiosSedes, existentes: readonly Sede[]) => Promise<Resultado<T, ErrorSede>>,
  ): Promise<Resultado<T, ErrorSede>> {
    return this.sedes.cambiar(contextoDe(solicitante), async (c) => {
      const actor = actorVigente(await c.miembro(solicitante.acceso.miembroId));
      if (!actor?.esDueno) return fallo(errorSede('sede.fuera_de_alcance'));
      return trabajo(c, await c.sedes());
    });
  }

  private evento(tipo: TipoEvento, carga: unknown) {
    return { tipo, ocurridoEn: this.ahora(), carga };
  }
}

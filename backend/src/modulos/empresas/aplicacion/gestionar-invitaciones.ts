import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { baseDeUsuario } from '../../../compartido/dominio/usuario';
import { type AsignacionRol, type ErrorEquipo, errorEquipo } from '../dominio/equipo';
import {
  type ErrorInvitacion,
  errorInvitacion,
  type Invitacion,
  venceDesde,
} from '../dominio/invitacion';
import {
  puedeGestionar,
  validarAnulacion,
  validarNuevaInvitacion,
  validarReenvio,
} from '../dominio/politica-invitacion';
import { actorVigente } from '../dominio/politica-equipo';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { actorDe } from './actor-equipo';
import type {
  CambiosInvitaciones,
  GeneradorIds,
  GeneradorTokens,
  RepositorioInvitaciones,
} from './puertos/invitaciones';

/** Enlace listo para compartir: el token solo existe en esta respuesta. */
export interface EnlaceInvitacion {
  readonly invitacionId: string;
  readonly usuario: string;
  readonly token: string;
  readonly venceEn: Date;
}

type ErrorGestion = ErrorEquipo | ErrorInvitacion;

/**
 * Invitaciones al equipo (#61 parte B, ADR-0013). Cada cambio corre con la empresa bloqueada, relee a quien pide,
 * aplica la política del dominio y deja un evento con solo ids.
 */
export class GestionarInvitaciones {
  constructor(
    private readonly invitaciones: RepositorioInvitaciones,
    private readonly tokens: GeneradorTokens,
    private readonly nuevoId: GeneradorIds,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async pendientes(solicitante: Solicitante): Promise<readonly Invitacion[]> {
    const actor = actorDe(solicitante);
    const todas = await this.invitaciones.pendientes(contextoDe(solicitante));
    return todas.filter((i) => puedeGestionar(actor, i));
  }

  invitar(
    solicitante: Solicitante,
    datos: { readonly nombre: string; readonly roles: readonly AsignacionRol[] },
  ): Promise<Resultado<EnlaceInvitacion, ErrorGestion>> {
    return this.invitaciones.gestionar(contextoDe(solicitante), async (c) => {
      const actor = actorVigente(await c.miembro(solicitante.acceso.miembroId));
      if (!actor) return fallo(errorEquipo('equipo.fuera_de_alcance'));
      const ahora = this.ahora();
      const sedes = await c.sedes();
      const roles = validarNuevaInvitacion(
        actor,
        datos.roles,
        [...sedes.keys()],
        await c.sinAceptar(),
      );
      if (!roles.ok) return roles;
      const id = this.nuevoId();
      const sede = sedes.get(roles.valor[0]!.sedeId) ?? '';
      const usuario = await c.reservarUsuario(baseDeUsuario(datos.nombre, sede), id);
      const venceEn = venceDesde(ahora);
      const nombre = datos.nombre.trim().replace(/\s+/g, ' ');
      await c.crear({
        id,
        nombre,
        usuario,
        roles: roles.valor,
        creadaPor: actor.miembroId,
        venceEn,
      });
      await c.registrar(this.evento('empresas.invitacion-creada', id));
      return exito(await this.emitir(c, id, usuario, venceEn));
    });
  }

  reenviar(
    solicitante: Solicitante,
    id: string,
  ): Promise<Resultado<EnlaceInvitacion, ErrorGestion>> {
    return this.invitaciones.gestionar(contextoDe(solicitante), async (c) => {
      const objetivo = await this.objetivo(c, solicitante, id);
      if (!objetivo.ok) return objetivo;
      const valida = validarReenvio(objetivo.valor.actor, objetivo.valor.invitacion);
      if (!valida.ok) return valida;
      const venceEn = venceDesde(this.ahora());
      await c.renovar(id, venceEn);
      await c.registrar(this.evento('empresas.invitacion-reenviada', id));
      return exito(await this.emitir(c, id, valida.valor.usuario, venceEn));
    });
  }

  anular(solicitante: Solicitante, id: string): Promise<Resultado<void, ErrorGestion>> {
    return this.invitaciones.gestionar(contextoDe(solicitante), async (c) => {
      const objetivo = await this.objetivo(c, solicitante, id);
      if (!objetivo.ok) return objetivo;
      const valida = validarAnulacion(objetivo.valor.actor, objetivo.valor.invitacion);
      if (!valida.ok) return valida;
      await c.anular(id);
      await c.registrar(this.evento('empresas.invitacion-anulada', id));
      return exito(undefined);
    });
  }

  private async objetivo(c: CambiosInvitaciones, solicitante: Solicitante, id: string) {
    const actor = actorVigente(await c.miembro(solicitante.acceso.miembroId));
    if (!actor) return fallo(errorEquipo('equipo.fuera_de_alcance'));
    const invitacion = await c.invitacion(id);
    if (!invitacion) return fallo(errorInvitacion('invitaciones.inexistente'));
    return exito({ actor, invitacion });
  }

  private async emitir(c: CambiosInvitaciones, id: string, usuario: string, venceEn: Date) {
    const { token, hash } = this.tokens.nuevo();
    await c.emitirToken(id, hash, venceEn);
    return { invitacionId: id, usuario, token, venceEn };
  }

  private evento(tipo: TipoEvento, invitacionId: string) {
    return { tipo, ocurridoEn: this.ahora(), carga: { invitacionId } };
  }
}

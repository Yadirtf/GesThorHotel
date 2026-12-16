import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosInvitaciones,
  InvitacionNueva,
  RepositorioInvitaciones,
} from '../../../src/modulos/empresas/aplicacion/puertos/invitaciones';
import type { MiembroEquipo } from '../../../src/modulos/empresas/dominio/equipo';
import type { Invitacion } from '../../../src/modulos/empresas/dominio/invitacion';
import { SEDE_1, SEDE_2 } from './equipo-en-memoria';

/** Invitaciones de una empresa en memoria, con la reserva de usuarios global como en la base. */
export function invitacionesEnMemoria(
  miembros: MiembroEquipo[] | (() => MiembroEquipo[]),
  usados = new Set<string>(),
) {
  const actuales = () => (typeof miembros === 'function' ? miembros() : miembros);
  const invitaciones = new Map<string, Invitacion & { creadaPor: string }>();
  const tokens = new Map<string, string>();
  const eventos: EventoDominio[] = [];
  const cambios: CambiosInvitaciones = {
    miembro: (id) => Promise.resolve(actuales().find((m) => m.miembroId === id) ?? null),
    sedes: () =>
      Promise.resolve(
        new Map([
          [SEDE_1, 'Las Brisas'],
          [SEDE_2, 'Centro'],
        ]),
      ),
    sinAceptar: () =>
      Promise.resolve([...invitaciones.values()].filter((i) => i.estado === 'pendiente').length),
    invitacion: (id) => Promise.resolve(invitaciones.get(id) ?? null),
    reservarUsuario: (base) => {
      let n = 1;
      let candidato = base;
      while (usados.has(candidato)) candidato = `${base}${++n}`;
      usados.add(candidato);
      return Promise.resolve(candidato);
    },
    crear: (i: InvitacionNueva) => {
      invitaciones.set(i.id, { ...i, estado: 'pendiente', reenvios: 0 });
      return Promise.resolve();
    },
    renovar: (id, venceEn) => {
      const i = invitaciones.get(id)!;
      invitaciones.set(id, { ...i, venceEn, reenvios: i.reenvios + 1 });
      return Promise.resolve();
    },
    anular: (id) => {
      const i = invitaciones.get(id)!;
      invitaciones.set(id, { ...i, estado: 'anulada' });
      usados.delete(i.usuario);
      tokens.delete(id);
      return Promise.resolve();
    },
    emitirToken: (id, hash) => {
      tokens.set(id, Buffer.from(hash).toString('hex'));
      return Promise.resolve();
    },
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioInvitaciones = {
    pendientes: () =>
      Promise.resolve([...invitaciones.values()].filter((i) => i.estado === 'pendiente')),
    gestionar: (_contexto, trabajo) => trabajo(cambios),
  };
  return { repositorio, invitaciones, tokens, eventos, usados };
}

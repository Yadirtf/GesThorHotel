import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosSedes,
  RepositorioSedes,
} from '../../../src/modulos/empresas/aplicacion/puertos/sedes';
import type { MiembroEquipo } from '../../../src/modulos/empresas/dominio/equipo';
import type { Sede } from '../../../src/modulos/empresas/dominio/sede';

export const sede = (sedeId: string, cambios: Partial<Sede> = {}): Sede => ({
  sedeId,
  nombre: `Sede ${sedeId.slice(0, 4)}`,
  municipioCodigo: '47001',
  rnt: null,
  estado: 'activa',
  ...cambios,
});

/** Sedes de una empresa en memoria, con quien pide, para casos de uso y e2e. Guarda los eventos. */
export function sedesEnMemoria(
  iniciales: Sede[],
  miembros: MiembroEquipo[],
  conInvitaciones: readonly string[] = [],
) {
  const sedes = new Map(iniciales.map((s) => [s.sedeId, { ...s }]));
  const eventos: EventoDominio[] = [];
  const cambios: CambiosSedes = {
    miembro: (id) => Promise.resolve(miembros.find((m) => m.miembroId === id) ?? null),
    sedes: () => Promise.resolve([...sedes.values()]),
    crear: (sedeId, datos) => {
      sedes.set(sedeId, { sedeId, ...datos, estado: 'activa' });
      return Promise.resolve();
    },
    actualizar: (sedeId, c) => {
      const actual = sedes.get(sedeId);
      if (actual) sedes.set(sedeId, { ...actual, ...c });
      return Promise.resolve();
    },
    cambiarEstado: (sedeId, estado) => {
      const actual = sedes.get(sedeId);
      if (actual) sedes.set(sedeId, { ...actual, estado });
      return Promise.resolve();
    },
    conInvitacionesPendientes: (sedeId) => Promise.resolve(conInvitaciones.includes(sedeId)),
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioSedes = {
    listar: () => Promise.resolve([...sedes.values()]),
    cambiar: (_contexto, trabajo) => trabajo(cambios),
  };
  return { repositorio, sedes, eventos };
}

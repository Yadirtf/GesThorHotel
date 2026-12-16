import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  CambiosEquipo,
  DirectorioDelEquipo,
  FichaMiembro,
  RepositorioEquipo,
} from '../../../src/modulos/empresas/aplicacion/puertos/equipo';

export const SEDE_1 = '11111111-1111-4111-8111-111111111111';
export const SEDE_2 = '22222222-2222-4222-8222-222222222222';

/** Equipo de una empresa en memoria, para casos de uso y e2e. Guarda los eventos registrados. */
export function equipoEnMemoria(iniciales: FichaMiembro[], sedes = [SEDE_1, SEDE_2]) {
  const miembros = new Map(iniciales.map((m) => [m.miembroId, { ...m }]));
  const eventos: EventoDominio[] = [];
  const cambios: CambiosEquipo = {
    miembro: (id) => Promise.resolve(miembros.get(id) ?? null),
    duenosActivos: () =>
      Promise.resolve(
        [...miembros.values()].filter((m) => m.esDueno && m.estado === 'activo').length,
      ),
    sedes: () => Promise.resolve(sedes),
    guardarRoles: (id, roles) => {
      const m = miembros.get(id);
      if (m) miembros.set(id, { ...m, roles });
      return Promise.resolve();
    },
    cambiarEstado: (id, estado) => {
      const m = miembros.get(id);
      if (m) miembros.set(id, { ...m, estado });
      return Promise.resolve();
    },
    cambiarDueno: (id, esDueno) => {
      const m = miembros.get(id);
      if (m) miembros.set(id, { ...m, esDueno });
      return Promise.resolve();
    },
    registrar: (evento) => {
      eventos.push(evento);
      return Promise.resolve();
    },
  };
  const repositorio: RepositorioEquipo = {
    listar: () =>
      Promise.resolve(
        [...miembros.values()].map((m) => ({
          miembroId: m.miembroId,
          esDueno: m.esDueno,
          estado: m.estado,
          roles: m.roles,
          cuentaId: `cuenta-${m.miembroId}`,
        })),
      ),
    cambiar: (_contexto, trabajo) => trabajo(cambios),
  };
  const directorio: DirectorioDelEquipo = {
    delEquipo: () =>
      Promise.resolve(
        new Map(
          [...miembros.values()].map((m) => [
            `cuenta-${m.miembroId}`,
            { nombre: m.nombre, correo: m.correo ?? '' },
          ]),
        ),
      ),
  };
  return { repositorio, directorio, miembros, eventos };
}

export const ficha = (miembroId: string, cambios: Partial<FichaMiembro> = {}): FichaMiembro => ({
  miembroId,
  nombre: `Persona ${miembroId}`,
  correo: `${miembroId}@gesthor.test`,
  esDueno: false,
  estado: 'activo',
  roles: [],
  ...cambios,
});

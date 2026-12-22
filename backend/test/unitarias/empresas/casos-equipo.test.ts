import { describe, expect, it } from 'vitest';
import type { AccesoDePeticion } from '../../../src/compartido/dominio/acceso';
import { CambiarEquipo } from '../../../src/modulos/empresas/aplicacion/cambiar-equipo';
import { ConsultarEquipo } from '../../../src/modulos/empresas/aplicacion/consultar-equipo';
import { equipoEnMemoria, ficha, SEDE_1, SEDE_2 } from './equipo-en-memoria';

const EMPRESA = 'eeeeeeee-0000-4000-8000-000000000001';
const CUENTA = 'cccccccc-0000-4000-8000-000000000001';
const MIEMBRO_DUENO = 'aaaaaaaa-0000-4000-8000-000000000001';
const MIEMBRO_ADMIN = 'aaaaaaaa-0000-4000-8000-000000000002';
const ROSA = 'aaaaaaaa-0000-4000-8000-000000000003';
const LUIS = 'aaaaaaaa-0000-4000-8000-000000000004';

const acceso = (miembroId: string, esDueno: boolean): AccesoDePeticion => ({
  miembroId,
  esDueno,
  sedeActivaId: SEDE_1,
  rol: esDueno ? 'dueno' : 'administrador',
  permisos: ['equipo.ver', 'equipo.gestionar'],
  soloLectura: false,
  sedes: esDueno
    ? [
        { sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' },
        { sedeId: SEDE_2, nombre: 'Playa', rol: 'dueno' },
      ]
    : [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'administrador' }],
});
const comoDueno = { cuentaId: CUENTA, empresaId: EMPRESA, acceso: acceso(MIEMBRO_DUENO, true) };
const comoAdmin = { cuentaId: CUENTA, empresaId: EMPRESA, acceso: acceso(MIEMBRO_ADMIN, false) };

const armar = () =>
  equipoEnMemoria([
    ficha(MIEMBRO_DUENO, { esDueno: true }),
    ficha(MIEMBRO_ADMIN, { roles: [{ sedeId: SEDE_1, rol: 'administrador' }] }),
    ficha(ROSA, { roles: [{ sedeId: SEDE_1, rol: 'recepcion' }] }),
    ficha(LUIS, { roles: [{ sedeId: SEDE_2, rol: 'mantenimiento' }] }),
  ]);

describe('casos de uso del equipo', () => {
  it('el dueño ve a todos; el administrador, a los dueños y a quien tiene rol en sus sedes', async () => {
    const { repositorio, directorio } = armar();
    const consultar = new ConsultarEquipo(repositorio, directorio);
    expect((await consultar.ejecutar(comoDueno)).map((m) => m.miembroId)).toHaveLength(4);
    const vistos = await consultar.ejecutar(comoAdmin);
    expect(vistos.map((m) => m.miembroId).sort()).toEqual(
      [MIEMBRO_DUENO, MIEMBRO_ADMIN, ROSA].sort(),
    );
  });

  it('cambia roles, da de baja, nombra dueño y deja un evento sin datos personales por cambio', async () => {
    const { repositorio, miembros, eventos } = armar();
    const cambiar = new CambiarEquipo(repositorio, () => new Date('2026-12-16T12:00:00Z'));
    expect(
      (await cambiar.cambiarRoles(comoAdmin, ROSA, [{ sedeId: SEDE_1, rol: 'ama-de-llaves' }])).ok,
    ).toBe(true);
    expect((await cambiar.cambiarEstado(comoAdmin, ROSA, 'inactivo')).ok).toBe(true);
    expect((await cambiar.cambiarDueno(comoDueno, LUIS, true)).ok).toBe(true);
    expect(miembros.get(LUIS)).toMatchObject({ esDueno: true, roles: [] });
    expect(eventos.map((e) => e.tipo)).toEqual([
      'empresas.roles-cambiados',
      'empresas.miembro-desactivado',
      'empresas.dueno-cambiado',
    ]);
    expect(JSON.stringify(eventos)).not.toMatch(/@|Persona/);
  });

  it('repetir un cambio que ya está hecho no deja otro evento; un miembro ajeno da 404', async () => {
    const { repositorio, eventos } = armar();
    const cambiar = new CambiarEquipo(repositorio);
    expect((await cambiar.cambiarEstado(comoDueno, ROSA, 'activo')).ok).toBe(true);
    expect((await cambiar.cambiarDueno(comoDueno, MIEMBRO_DUENO, true)).ok).toBe(false);
    expect(eventos).toEqual([]);
    for (const r of [
      await cambiar.cambiarRoles(comoDueno, 'otro', []),
      await cambiar.cambiarEstado(comoDueno, 'otro', 'inactivo'),
      await cambiar.cambiarDueno(comoDueno, 'otro', true),
    ]) {
      expect(r.ok ? 'ok' : r.error.codigo).toBe('equipo.miembro_inexistente');
    }
  });

  it('quien perdió su rol mientras viajaba su petición actúa con lo que tiene ahora', async () => {
    const { repositorio, miembros, eventos } = armar();
    miembros.set(MIEMBRO_ADMIN, { ...miembros.get(MIEMBRO_ADMIN)!, roles: [] });
    const r = await new CambiarEquipo(repositorio).cambiarEstado(comoAdmin, ROSA, 'inactivo');
    expect(r.ok ? 'ok' : r.error.codigo).toBe('equipo.fuera_de_alcance');
    miembros.set(MIEMBRO_DUENO, { ...miembros.get(MIEMBRO_DUENO)!, estado: 'inactivo' });
    const d = await new CambiarEquipo(repositorio).cambiarDueno(comoDueno, LUIS, true);
    expect(d.ok ? 'ok' : d.error.codigo).toBe('equipo.fuera_de_alcance');
    expect(eventos).toEqual([]);
  });

  it('el administrador no puede tocar a quien está en una sede que no administra', async () => {
    const { repositorio } = armar();
    const r = await new CambiarEquipo(repositorio).cambiarEstado(comoAdmin, LUIS, 'inactivo');
    expect(r.ok ? 'ok' : r.error.codigo).toBe('equipo.fuera_de_alcance');
  });
});

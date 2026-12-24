import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { estadosParaLimpiezaPg } from '../../src/modulos/habitaciones/infraestructura/estados-para-limpieza-pg';
import { ConsultarMisTareas } from '../../src/modulos/limpieza/aplicacion/consultar-mis-tareas';
import { ConsultarReparto } from '../../src/modulos/limpieza/aplicacion/consultar-reparto';
import { GuardarReparto } from '../../src/modulos/limpieza/aplicacion/guardar-reparto';
import { MarcarTarea } from '../../src/modulos/limpieza/aplicacion/marcar-tarea';
import { RepositorioRepartoPg } from '../../src/modulos/limpieza/infraestructura/repositorio-reparto-pg';
import { PersonalDeSedePg } from '../../src/modulos/empresas/infraestructura/personal-de-sede-pg';
import { DirectorioCuentasPg } from '../../src/modulos/identidad/infraestructura/directorio-cuentas-pg';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { codigo, habitaciones, s } from './apoyo-habitaciones';
import { dia, ejecutor, hotel, insertar, otroEjecutor, tipoCon } from './apoyo-reservas';
import { sembrarMiembro } from './rls/semillas';

/** El reparto (#89) sobre la base real: gesthor_app con RLS, el turno de la sede y los candados de las habitaciones. */
const reloj = { ahora: () => new Date() };
const instancia = () =>
  new RepositorioRepartoPg(otroEjecutor(), estadosParaLimpiezaPg, ocupacionDelDiaPg);
const reparto = instancia();
const sede = new PersonalDeSedePg(ejecutor, new DirectorioCuentasPg(ejecutor));
const personal = {
  asignables: async (contexto: Parameters<typeof sede.conPermiso>[0]) =>
    (await sede.conPermiso(contexto, 'limpieza.propias')).map((p) => ({
      ...p,
      camarera: p.rol === 'camarera',
    })),
};
const guardar = new GuardarReparto(reparto, personal, reloj);
const otraInstancia = new GuardarReparto(instancia(), personal, reloj);
const ver = new ConsultarReparto(reparto, personal, reloj);
const mias = new ConsultarMisTareas(reparto, reloj);
const marcarla = new MarcarTarea(reparto, reloj);

const persona = async (rol: string, en = hotel.centro) => {
  const cuentaId = await sembrarMiembro(en.empresaId);
  const { rows } = await s.admin.pool.query<{ id: string }>(
    'SELECT id FROM miembros WHERE cuenta_id = $1',
    [cuentaId],
  );
  const miembroId = rows[0]!.id;
  await s.admin.pool.query(
    'INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, $4)',
    [en.empresaId, miembroId, en.acceso.sedeActivaId, rol],
  );
  return miembroId;
};
const como = (miembroId: string, en = hotel.centro): Solicitante => ({
  ...en,
  acceso: { ...en.acceso, miembroId },
});
const cambiar = async (
  ids: readonly string[],
  miembroId: string | null,
  visto: string | null = null,
  { con = guardar, en = hotel.centro }: { con?: GuardarReparto; en?: Solicitante } = {},
) =>
  codigo(
    await con.ejecutar(en, {
      fecha: dia(0),
      cambios: ids.map((habitacionId) => ({ habitacionId, miembroId, visto })),
    }),
  );
const deHoy = async (id: string) =>
  (await ver.ejecutar(hotel.centro)).habitaciones.find((h) => h.habitacionId === id);
const poner = (id: string, estado: string) =>
  s.admin.pool.query(
    `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado) VALUES ($1, $2, $3, $4)`,
    [hotel.empresaId, hotel.centro.acceso.sedeActivaId, id, estado],
  );
/** El disparador siempre pone la hora de ahora, y a estas pruebas no les puede importar qué hora es. */
const marcadaEn = async (id: string, dias: number) => {
  const c = await s.admin.pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL session_replication_role = replica');
    await c.query('UPDATE estados_habitacion SET marcada_en = $2 WHERE habitacion_id = $1', [
      id,
      `${dia(dias)}T12:00:00-05:00`,
    ]);
    await c.query('COMMIT');
  } finally {
    c.release();
  }
};

describe('reparto de la limpieza en PostgreSQL', () => {
  it('propone solo a quien limpia en esa sede; cada quien ve lo suyo', async () => {
    const { ids } = await tipoCon(3);
    const [rosa, luz] = [await persona('camarera'), await persona('ama-de-llaves')];
    const ajenas = [await persona('recepcion'), await persona('camarera', hotel.playa)];
    const baja = await persona('camarera');
    await s.admin.pool.query("UPDATE miembros SET estado = 'inactivo' WHERE id = $1", [baja]);
    const { personas } = await ver.ejecutar(hotel.centro);
    expect(personas.find((p) => p.miembroId === rosa)?.camarera).toBe(true);
    expect(personas.find((p) => p.miembroId === luz)?.camarera).toBe(false);
    expect(personas.some((p) => [...ajenas, baja].includes(p.miembroId))).toBe(false);
    for (const id of [...ajenas, baja]) {
      expect(await cambiar(ids, id)).toBe('limpieza.persona_no_disponible');
    }
    expect(await cambiar(ids.slice(0, 2), rosa)).toBe('ok');
    expect(await cambiar(ids.slice(2), luz)).toBe('ok');
    const suyas = await mias.ejecutar(como(rosa));
    expect(suyas.tareas.map((t) => t.habitacionId)).toEqual(ids.slice(0, 2));
    // En otra sede no tiene nada, ni se le puede dar algo de allá.
    expect((await mias.ejecutar(como(rosa, hotel.playa))).tareas).toEqual([]);
    expect(await cambiar(ids, null, rosa, { en: hotel.playa })).toBe(
      'limpieza.habitacion_no_disponible',
    );
  });

  it('marca solo lo suyo; si se la pasan a otra persona, ya no está en su lista', async () => {
    const { ids } = await tipoCon(1);
    const id = ids[0]!;
    const [rosa, luz] = [await persona('camarera'), await persona('camarera')];
    const limpiar = async (quien: string) =>
      codigo(await marcarla.ejecutar(como(quien), id, { estado: 'limpia', estadoVisto: 'sucia' }));
    expect(await limpiar(rosa)).toBe('limpieza.tarea_no_encontrada');
    await cambiar([id], rosa);
    expect(await limpiar(luz)).toBe('limpieza.tarea_no_encontrada');
    expect(await limpiar(rosa)).toBe('ok');
    expect(await deHoy(id)).toMatchObject({ estado: 'limpia', asignadaA: rosa });
    await cambiar([id], luz, rosa);
    expect(await limpiar(rosa)).toBe('limpieza.tarea_no_encontrada');
  });

  it('donde durmió alguien queda sucia al repartirla la primera vez, y solo esa', async () => {
    const { ids } = await tipoCon(4);
    const [sale, sigue, libre, deHoyMismo] = ids as [string, string, string, string];
    const rosa = await persona('camarera');
    await insertar(sale, dia(-1), dia(0));
    await insertar(sigue, dia(-2), dia(3));
    await insertar(deHoyMismo, dia(-1), dia(0));
    for (const id of ids) await poner(id, 'inspeccionada');
    for (const id of [sale, sigue, libre]) await marcadaEn(id, -1);
    await marcadaEn(deHoyMismo, 0);
    expect(await cambiar(ids, rosa)).toBe('ok');
    const leidas = await Promise.all(ids.map(deHoy));
    expect(leidas.map((h) => [h?.estado, h?.situacion])).toEqual([
      ['sucia', 'sale'],
      ['sucia', 'sigue'],
      ['inspeccionada', null],
      ['inspeccionada', 'sale'],
    ]);
    // Se la quitan ya limpia y se la devuelven: no se ensucia otra vez.
    await marcarla.ejecutar(como(rosa), sale, { estado: 'limpia', estadoVisto: 'sucia' });
    await marcadaEn(sale, -1);
    expect(await cambiar([sale], null, rosa)).toBe('ok');
    expect(await cambiar([sale], rosa)).toBe('ok');
    expect((await deHoy(sale))?.estado).toBe('limpia');
  });

  it('dos que reparten a la vez: una queda y la otra se entera; nada a medias', async () => {
    const { ids } = await tipoCon(3);
    const [rosa, luz] = [await persona('camarera'), await persona('camarera')];
    const r = await Promise.all([
      cambiar(ids, rosa),
      cambiar([...ids].reverse(), luz, null, { con: otraInstancia }),
    ]);
    expect(r.sort()).toEqual(['limpieza.reparto_cambio', 'ok']);
    const quienes = new Set((await Promise.all(ids.map(deHoy))).map((h) => h?.asignadaA));
    expect(quienes.size).toBe(1);
  });

  it('un reparto con una habitación que ya no está no guarda ninguna', async () => {
    const { ids } = await tipoCon(2);
    const rosa = await persona('camarera');
    await habitaciones.cambiarEstado(hotel.centro, ids[1]!, 'inactiva');
    expect(await cambiar(ids, rosa)).toBe('limpieza.habitacion_no_disponible');
    expect((await deHoy(ids[0]!))?.asignadaA).toBeNull();
  });

  it('repartir de nuevo lo mismo no deja otro hecho; eliminar la habitación borra su reparto', async () => {
    const { ids } = await tipoCon(1);
    const rosa = await persona('camarera');
    expect(await cambiar(ids, rosa)).toBe('ok');
    expect(await cambiar(ids, rosa)).toBe('ok');
    const { rows } = await s.admin.pool.query<{ carga: object }>(
      `SELECT carga FROM auditoria WHERE tipo = 'limpieza.habitaciones-asignadas' AND carga->>'miembroId' = $1`,
      [rosa],
    );
    expect(rows).toHaveLength(1);
    expect(codigo(await habitaciones.eliminar(hotel.centro, ids[0]!))).toBe('ok');
    const quedan = await s.admin.pool.query(
      'SELECT 1 FROM asignaciones_limpieza WHERE habitacion_id = $1',
      [ids[0]],
    );
    expect(quedan.rows).toEqual([]);
  });
});

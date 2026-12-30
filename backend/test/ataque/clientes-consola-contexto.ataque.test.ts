import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import {
  arreglo,
  contextoDe,
  type EnBase,
  enBase,
  llamadas,
  type Operadora,
  sid,
} from './apoyo-clientes';
import { limpiarPlanes, ponerPrimeros, sembrarPlan } from './apoyo-clientes-siembra';
import { limpiarDerechos, sembrarCortesia } from './apoyo-cortesias';
import { consultar } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Las lecturas entre hoteles de 0065: qué queda abierto al terminar y qué gana cada rol. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
let op: Operadora;

usarIpsDesde(58_200);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarDerechos();
  await quitarOperadores();
  op = await operador(hotelA.administrador);
  await sembrarCortesia(hotelA, op.cuentaId, 20);
  await sembrarCortesia(hotelB, op.cuentaId, 20);
  await sembrarPlan([hotelB.empresaId]);
  await ponerPrimeros([hotelA, hotelB]);
});
afterAll(async () => {
  await limpiarDerechos();
  await limpiarPlanes();
  await quitarOperadores();
});

const AJENAS = ['empresas', 'sedes', 'movimientos_derecho', 'ordenes_plan']
  .map(
    (t) =>
      `(SELECT count(*)::int FROM ${t} WHERE empresa_id <> '${hotelA.empresaId}') AS ajenas_${t}`,
  )
  .join(', ');
const NADA = {
  ajenas_empresas: 0,
  ajenas_sedes: 0,
  ajenas_movimientos_derecho: 0,
  ajenas_ordenes_plan: 0,
};
/** El contexto sigue igual y un SELECT directo no ve filas de otro hotel. */
async function sinRastro(b: EnBase, sedes: string, muestra: string): Promise<void> {
  const [fila] = await b.leer(
    `SELECT current_setting('app.empresa_id') AS empresa, current_setting('app.sedes') AS sedes,
            current_setting('app.usuario_id') AS usuario, ${AJENAS}`,
  );
  expect(fila, muestra).toEqual({
    empresa: hotelA.empresaId,
    sedes,
    usuario: op.cuentaId,
    ...NADA,
  });
}
const AMBOS = arreglo([hotelA.empresaId, hotelB.empresaId]);

describe('el contexto al terminar', () => {
  it.each(['', hotelA.sedeId])('queda como estaba, con app.sedes = «%s»', async (sedes) => {
    await enBase({ ...contextoDe(op), sedes }, async (b) => {
      for (const sql of llamadas(sid(op), AMBOS)) {
        const filas = await b.leer(sql);
        // La sesión del hotel A sí leyó al B: el control de que el contexto cambió por dentro.
        expect(JSON.stringify(filas)).toContain(hotelB.empresaId);
        await sinRastro(b, sedes, sql);
      }
    });
  });

  it('también con un cursor a medio leer, sin hoteles o rechazada', async () => {
    await enBase({ ...contextoDe(op), sedes: hotelA.sedeId }, async (b) => {
      const [hoteles, , derechos] = llamadas(sid(op), AMBOS) as [string, string, string];
      for (const [i, sql] of [hoteles, derechos].entries()) {
        await b.leer(`DECLARE c${i} CURSOR FOR ${sql}`);
        expect(await b.leer(`FETCH 1 FROM c${i}`)).toHaveLength(1);
        await sinRastro(b, hotelA.sedeId, `cursor ${i}`);
      }
      for (const sql of llamadas(sid(op), `'{}'::uuid[]`)) await b.leer(sql);
      await sinRastro(b, hotelA.sedeId, 'sin hoteles');
      for (const sql of llamadas(null, AMBOS)) expect(await b.probar(sql)).toBe(SIN_PERMISO);
      await sinRastro(b, hotelA.sedeId, 'rechazada');
    });
  });

  it('si falla dentro de un hotel ajeno y se atrapa el error, no se queda en él', async () => {
    const admin = conectarBasePrueba();
    const otra = await admin.pool.connect();
    // Cada función se traba en su tabla, ya con el contexto del primer hotel puesto.
    const trabas = ['public.sedes', 'public.ordenes_plan', 'public.movimientos_derecho'];
    try {
      for (const [i, sql] of llamadas(sid(op), arreglo([hotelB.empresaId])).entries()) {
        await enBase({ ...contextoDe(op), sedes: hotelA.sedeId }, async (b) => {
          await b.leer(`SET LOCAL lock_timeout = '150ms'`);
          await otra.query(`BEGIN; LOCK TABLE ${trabas[i]} IN ACCESS EXCLUSIVE MODE`);
          expect(await b.probar(sql), sql).toBe('55P03');
          // Y atrapado dentro de un bloque, que es otra forma de seguir en la misma transacción.
          await b.leer(
            `DO $$ BEGIN PERFORM count(*) FROM (${sql}) x; EXCEPTION WHEN lock_not_available THEN NULL; END $$`,
          );
          await otra.query('ROLLBACK');
          await sinRastro(b, hotelA.sedeId, `falla: ${sql}`);
        });
      }
    } finally {
      await otra.query('ROLLBACK');
      otra.release();
      await admin.pool.end();
    }
  });
});

describe('lo que gana cada rol', () => {
  it('la API no lee los NIT ni se vuelve gesthor_consola, ni toca sus funciones', async () => {
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      await enBase({ ...contextoDe(op), rol }, async (b) => {
        for (const sql of [
          'SELECT nit FROM plataforma.nits_registrados',
          'SELECT empresa_id FROM plataforma.nits_registrados LIMIT 1',
          'SELECT count(*) FROM plataforma.nits_registrados',
          'SELECT cuenta_id FROM plataforma.operadores',
          'GRANT gesthor_consola TO CURRENT_USER',
          'ALTER FUNCTION plataforma.derechos_para_operador(uuid, uuid[]) RESET ALL',
          'ALTER POLICY aislamiento ON public.empresas USING (true)',
        ])
          expect(await b.probar(sql), `${rol}: ${sql}`).toBe(SIN_PERMISO);
      });
    const miembros = await consultar(
      `SELECT r.rolname FROM pg_auth_members m JOIN pg_roles r ON r.oid IN (m.member, m.roleid)
        WHERE 'gesthor_consola'::regrole IN (m.member, m.roleid) AND r.rolname LIKE 'gesthor\\_%'
          AND r.rolname <> 'gesthor_consola'`,
      [],
    );
    expect(miembros).toEqual([]);
  });

  it('gesthor_consola solo lee sus columnas, no escribe nada, no entra ni manda', async () => {
    const columnas = await consultar<{ tabla: string; columnas: string }>(
      `SELECT c.oid::regclass::text AS tabla, string_agg(a.attname, ',' ORDER BY a.attname) AS columnas
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
        WHERE n.nspname IN ('public', 'plataforma') AND c.relkind IN ('r', 'p', 'v', 'm')
          AND has_column_privilege('gesthor_consola', c.oid, a.attnum, 'SELECT,INSERT,UPDATE')
        GROUP BY c.oid ORDER BY 1`,
      [],
    );
    expect(columnas.map((c) => `${c.tabla.replace('public.', '')}: ${c.columnas}`).sort()).toEqual([
      'empresas: empresa_id,razon_social',
      'movimientos_derecho: desde,empresa_id,id,modulo,origen,pago_ref,sede_id,tipo,vence_en',
      'ordenes_plan: empresa_id,estado,oferta_numero,plan_id,vigente_desde,vigente_hasta',
      'plataforma.nits_registrados: empresa_id,registrado_en',
      'plataforma.oferta_planes: nombre,numero,plan_id',
      'sedes: creada_en,empresa_id,estado,id,nombre',
    ]);
    const [rol] = await consultar(
      `SELECT rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreaterole,
              has_schema_privilege(oid, 'plataforma', 'CREATE') AS crea,
              (SELECT count(*)::int FROM information_schema.role_table_grants
                WHERE grantee = rolname AND privilege_type <> 'SELECT') AS escribe
         FROM pg_roles WHERE rolname = 'gesthor_consola'`,
      [],
    );
    expect(Object.values(rol!)).toEqual([false, false, false, false, false, false, 0]);
  });

  it('gesthor_consola, sin el contexto de un hotel, no ve ninguno; con él, solo ese', async () => {
    const leer = (empresa: string) =>
      enBase({ rol: 'gesthor_consola', empresa, sedes: hotelB.sedeId }, async (b) => {
        const filas = await b.leer('SELECT DISTINCT empresa_id FROM public.sedes');
        for (const sql of [
          'SELECT nit FROM public.empresas',
          'SELECT nit FROM plataforma.nits_registrados',
          'SELECT total FROM public.ordenes_plan',
          'SELECT motivo, actor_id FROM public.movimientos_derecho',
          'SELECT 1 FROM plataforma.cuentas',
          'SELECT 1 FROM plataforma.sesiones',
          'SELECT 1 FROM public.reservas',
          'UPDATE public.sedes SET nombre = nombre',
        ])
          expect(await b.probar(sql), sql).toBe(SIN_PERMISO);
        return filas;
      });
    expect(await leer('')).toEqual([]);
    expect(await leer(hotelB.empresaId)).toEqual([{ empresa_id: hotelB.empresaId }]);
  });
});

import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { RegistroActividadPg } from '../../src/modulos/auditoria/infraestructura/registro-actividad-pg';
import { armarSesionesPg } from './apoyo-sesiones';
import { apoyoSoporte } from './apoyo-soporte';
import { conectarComoApp, contexto } from './rls/conexion-como-app';
import { sembrarLlegada } from './rls/tablas-firmas';

/** Lo que el soporte no ve del huésped, y lo que el hotel no ve del soporte (#118). */
const s = armarSesionesPg();
const p = apoyoSoporte(s);
const app = conectarComoApp();
afterAll(async () => {
  await s.admin.pool.query('DELETE FROM plataforma.operadores');
  await app.pool.end();
  await s.cerrarConexiones();
});

const TABLAS = ['huespedes', 'autorizaciones_huesped', 'responsables_datos', 'firmas_llegada'];

async function sedeDe(empresaId: string): Promise<string> {
  const { rows } = await s.admin.pool.query<{ id: string }>(
    'SELECT id FROM sedes WHERE empresa_id = $1 LIMIT 1',
    [empresaId],
  );
  return rows[0]?.id ?? '';
}
async function hotelConFirma() {
  const { empresaId } = await p.hotel();
  const sedeId = await sedeDe(empresaId);
  await s.admin.pool.query(
    `INSERT INTO firmas_llegada (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
     VALUES ($1, $2, $3, 1, decode(repeat('07', 120), 'hex'), '0123456789abcdef')`,
    [empresaId, sedeId, await sembrarLlegada(empresaId, sedeId)],
  );
  return { empresaId, sedeId };
}

describe('sin_soporte', () => {
  it('está en las cuatro tablas del huésped, restrictiva y para todo', async () => {
    const { rows } = await s.admin.pool.query<{ tabla: string }>(
      `SELECT c.relname AS tabla FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
        WHERE p.polname = 'sin_soporte' AND NOT p.polpermissive AND p.polcmd = '*' ORDER BY 1`,
    );
    expect(rows.map((r) => r.tabla)).toEqual(TABLAS.toSorted());
  });

  it('con un acceso de soporte ninguna muestra nada; sin él, lo de siempre', async () => {
    const h = await hotelConFirma();
    const cuantas = (soporte: string) =>
      ejecutarEnEmpresa(app, contexto(h.empresaId, h.sedeId), async (tx) => {
        await tx.execute(sql`SELECT set_config('app.soporte', ${soporte}, true)`);
        const cada = [];
        for (const tabla of TABLAS) {
          const { rows } = await tx.execute<{ n: number }>(
            sql`SELECT count(*)::int AS n FROM ${sql.identifier(tabla)}`,
          );
          cada.push(rows[0]?.n);
        }
        return cada;
      });
    expect(await cuantas('')).toEqual([1, 1, 1, 1]);
    expect(await cuantas('si')).toEqual([0, 0, 0, 0]);
  });
});

describe('quién entró', () => {
  it('no se sabe filtrando por una persona, aunque también sea del hotel', async () => {
    const operador = await p.operador();
    await p.abrir(operador, operador.empresaId);
    const registro = new RegistroActividadPg({
      ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
    });
    const donde = contexto(operador.empresaId, await sedeDe(operador.empresaId));
    const leer = async (usuarioId: string | null) => {
      const hechos = await registro.leer(donde, {
        periodo: { inicio: new Date(Date.now() - 3_600_000), fin: new Date(Date.now() + 60_000) },
        usuarioId,
        tipos: null,
        despuesDe: null,
        cuantos: 50,
      });
      return hechos.map(({ tipo }) => tipo);
    };
    expect(await leer(null)).toContain('identidad.soporte-iniciado');
    const suyos = await leer(operador.cuentaId);
    expect(suyos).toContain('identidad.sesion-abierta');
    expect(suyos).not.toContain('identidad.soporte-iniciado');
  });
});

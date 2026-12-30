import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { crearEjecutorIdentidad } from '../../src/compartido/infraestructura/base-datos/ejecutor-identidad';
import {
  anotarSoporte,
  ejecutarConContexto,
} from '../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import { conectarComoApp, contexto } from '../integracion/rls/conexion-como-app';
import { comoRol, resultadoSql } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import {
  accesoDe,
  limpiarSoporte,
  type Operador,
  persona,
  registroDe,
  visita,
} from './apoyo-soporte';
import { usarIpsDesde } from './cliente';

/** Lo que la base impide aunque la API se equivoque o le roben sus credenciales (#118, 0068). */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const SOLO_LECTURA = '25006';
const app = conectarComoApp();
const enA = contexto(hotelA.empresaId, hotelA.sedeId);
let op: Operador;

usarIpsDesde(63_600);
beforeAll(async () => {
  op = await persona();
});
afterAll(async () => {
  await limpiarSoporte(op ? [op] : []);
  await restaurarHoteles();
  await app.pool.end();
});

/** Como una petición con token de soporte: lo anota quien comprueba el token. */
const comoSoporte = <T>(trabajo: () => Promise<T>): Promise<T> =>
  ejecutarConContexto({ idPeticion: randomUUID() }, () => {
    anotarSoporte(randomUUID());
    return trabajo();
  });
const codigoDe = (trabajo: Promise<unknown>): Promise<unknown> =>
  trabajo.then(
    () => 'pasó',
    (e: { code?: string; cause?: { code?: string } }) => e.cause?.code ?? e.code,
  );
const piso = () => sql`INSERT INTO pisos (empresa_id, sede_id, id, nombre)
  VALUES (${hotelA.empresaId}, ${hotelA.sedeId}, ${randomUUID()}, ${`Piso ${randomUUID().slice(0, 8)}`})`;

describe('un caso de uso que olvidó la solo lectura', () => {
  it('con soloLectura en false, la base rechaza escribir y no deja volver a permitirlo', async () => {
    const intentos = [
      [piso()],
      [sql`UPDATE sedes SET nombre = nombre`],
      [sql`SET TRANSACTION READ WRITE`, piso()],
      [sql`SELECT set_config('transaction_read_only', 'off', true)`, piso()],
      [sql`SELECT set_config('app.soporte', '', true)`, piso()],
    ];
    for (const pasos of intentos) {
      const codigo = await codigoDe(
        comoSoporte(() =>
          ejecutarEnEmpresa(app, enA, async (tx) => {
            for (const paso of pasos) await tx.execute(paso);
          }),
        ),
      );
      expect([SOLO_LECTURA, '25001']).toContain(codigo);
    }
    // Sin soporte, la misma escritura sí pasa: lo que la frena es eso.
    expect(await codigoDe(ejecutarEnEmpresa(app, enA, (tx) => tx.execute(piso())))).toBe('pasó');
  });

  it('por el ejecutor de identidad tampoco, ni con la conexión que abre sesiones', async () => {
    const quien = { cuentaId: op.cuentaId, empresaId: op.hotel.empresaId };
    const deSesion = conectarComoApp('gesthor_sesion');
    try {
      for (const [conexion, consulta] of [
        [app, sql`UPDATE miembros SET estado = estado`],
        [deSesion, sql`SELECT * FROM plataforma.contar_reautenticacion()`],
      ] as const) {
        const correr = () =>
          crearEjecutorIdentidad(conexion).ejecutar(quien, (tx) => tx.execute(consulta));
        expect(await codigoDe(comoSoporte(correr))).toBe(SOLO_LECTURA);
      }
    } finally {
      await deSesion.pool.end();
    }
  });
});

const ABRIR = `SELECT * FROM plataforma.abrir_soporte($1, $2, 'Motivo inventado por mi', 'x', '\\x00', 1, NULL)`;
const EVENTO = `INSERT INTO plataforma.outbox (tipo, version, carga) VALUES ('identidad.soporte-terminado', 1, '{}')`;

describe('con las credenciales de la API robadas', () => {
  it('no se abre, cierra, lee ni cambia un acceso, ni se inventan sus eventos', async () => {
    const { token, llamar } = await visita(op, hotelB);
    const id = accesoDe(token);
    const antes = await registroDe(hotelB.empresaId);
    const como = {
      ...{ empresaId: hotelB.empresaId, activa: hotelB.sedeId, usuario: op.cuentaId },
    };
    const ataques: [string, unknown[]?][] = [
      [ABRIR, [id, hotelA.empresaId]],
      [`SELECT plataforma.cerrar_soporte($1, NULL)`, [id]],
      [`SELECT plataforma.terminar_soporte($1, 'salio', now())`, [id]],
      [`SELECT plataforma.evento_soporte($1, $2, 'x', '{}', now())`, [id, hotelB.empresaId]],
      ['TABLE plataforma.accesos_soporte'],
      [`UPDATE plataforma.accesos_soporte SET vence_en = now() + interval '1 day'`],
      ['DELETE FROM plataforma.accesos_soporte'],
      [EVENTO],
      [`DELETE FROM public.auditoria WHERE tipo LIKE 'identidad.soporte-%'`],
      [`UPDATE public.auditoria SET tipo = 'x' WHERE tipo LIKE 'identidad.soporte-%'`],
      ['DROP POLICY sin_soporte ON public.huespedes'],
      ['ALTER FUNCTION plataforma.soporte_en_curso(uuid) OWNER TO gesthor_app'],
    ];
    for (const rol of ['gesthor_app', 'gesthor_worker', 'gesthor_lectura'])
      for (const [consulta, valores] of ataques) {
        // Al despachador le toca leer y borrar lo suyo, no fabricar esto.
        const r = await resultadoSql(como, consulta, valores, rol);
        expect(r, `${rol}: ${consulta}`).toBe(SIN_PERMISO);
      }
    expect(await registroDe(hotelB.empresaId)).toEqual(antes);
    expect((await llamar('GET', '/api/v1/sedes')).estado).toBe(200);
  });

  it('la conexión de sesiones no lee la tabla ni inventa eventos, y sin la prueba no abre', async () => {
    const como = { empresaId: op.hotel.empresaId, usuario: op.cuentaId };
    const [{ id }] = (await consultar<{ id: string }>(
      'SELECT id FROM plataforma.sesiones WHERE cuenta_id = $1 AND revocada_en IS NULL LIMIT 1',
      [op.cuentaId],
    )) as [{ id: string }];
    for (const consulta of [
      'TABLE plataforma.accesos_soporte',
      EVENTO,
      `SELECT plataforma.evento_soporte('${id}', '${id}', 'x', '{}', now())`,
      `SELECT plataforma.terminar_soporte('${id}', 'salio', now())`,
    ])
      expect(await resultadoSql(como, consulta, [], 'gesthor_sesion'), consulta).toBe(SIN_PERMISO);
    const [fila] = await comoRol(
      como,
      async (c) => (await c.query<{ resultado: string }>(ABRIR, [id, hotelA.empresaId])).rows,
      'gesthor_sesion',
    );
    expect(fila?.resultado).toBe('reautenticacion');
    // Con la sesión de otra persona ni siquiera llega a preguntar.
    const ajena = { empresaId: hotelA.empresaId, usuario: randomUUID() };
    expect(await resultadoSql(ajena, ABRIR, [id, hotelA.empresaId], 'gesthor_sesion')).toBe(
      SIN_PERMISO,
    );
  });

  it('preguntar por un acceso ajeno siempre da falso, y no deja abierto otro hotel', async () => {
    const id = accesoDe((await visita(op, hotelB)).token);
    const vive = (empresaId: string, usuario: string) =>
      comoRol({ empresaId, usuario }, async (c) => {
        const { rows } = await c.query<{ si: boolean; empresa: string; sedes: number }>(
          `SELECT plataforma.soporte_en_curso($1) AS si, current_setting('app.empresa_id') AS empresa,
                  (SELECT count(*)::int FROM empresas WHERE empresa_id <> $2) AS sedes`,
          [id, empresaId],
        );
        return rows[0];
      });
    const { empresaId } = hotelB;
    expect(await vive(empresaId, op.cuentaId)).toEqual({ si: true, empresa: empresaId, sedes: 0 });
    expect((await vive(hotelA.empresaId, op.cuentaId))?.si).toBe(false);
    expect((await vive(empresaId, randomUUID()))?.si).toBe(false);
  });
});

import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { entrarCon, type Marcado, marcado, type Sesion } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { fotoPines, limpiarPines, type Persona, personaConPin, vivasConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Entrar con PIN (#66) para quien ya tiene SQL con un rol de la API: tablas y funciones definer de 0024. */
const { hotelA, hotelB } = inject('entorno');
const SIN_PERMISO = '42501';
const REFRESH = "sha256('ataque-pin'::bytea)";
const FALSO = '$argon2id$v=19$m=19456,t=2,p=1$falso$falso';
let caja: Marcado;
let luis: Persona & { sesion: Sesion };

usarIpsDesde(190);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
});
afterAll(limpiarPines);

/** Como el rol y el contexto que elija el atacante, siempre deshecho: las filas, o el código del rechazo. */
async function probar(rol: string, sql: string, usuario = '', empresa = '') {
  const conexion = conectarComoApp(rol);
  const cliente = await conexion.pool.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query(
      `SELECT set_config('app.usuario_id', $1, true), set_config('app.empresa_id', $2, true)`,
      [usuario, empresa],
    );
    return (await cliente.query<Record<string, unknown>>(sql)).rows;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin código';
  } finally {
    await cliente.query('ROLLBACK');
    cliente.release();
    await conexion.pool.end();
  }
}
const token = () => `sha256('${caja.cookie}'::bytea)`;
const abrir = (hash: string, miembro = luis.miembroId) =>
  `SELECT * FROM plataforma.abrir_sesion_pin(${token()}, '${miembro}', '${hash}', ${REFRESH}, NULL, '', '')`;

describe('roles de la base', () => {
  it('ningún rol de la API lee ni toca los hashes, los frenos o los contadores', async () => {
    for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
      for (const sql of [
        'SELECT * FROM plataforma.pines',
        'DELETE FROM plataforma.pines',
        'SELECT * FROM plataforma.frenos_pin',
        'DELETE FROM plataforma.frenos_pin',
        'UPDATE plataforma.dispositivos SET fallos = 0',
        `SELECT * FROM plataforma.personas_con_pin('${hotelA.empresaId}', '${hotelA.sedeId}', NULL)`,
      ])
        expect(await probar(rol, sql, luis.cuentaId, hotelA.empresaId), `${rol}: ${sql}`).toBe(
          SIN_PERMISO,
        );
  });

  it('la API de negocio (gesthor_app) no lista, cuenta, abre ni guarda', async () => {
    for (const sql of [
      `SELECT * FROM plataforma.personas_del_dispositivo(${token()})`,
      `SELECT * FROM plataforma.contar_intento_pin(${token()}, '${luis.miembroId}')`,
      `SELECT plataforma.registrar_fallo_pin(${token()}, '${luis.miembroId}')`,
      abrir(FALSO),
      'SELECT * FROM plataforma.mi_pin()',
      'SELECT plataforma.guardar_mi_pin(NULL, NULL)',
    ])
      expect(await probar('gesthor_app', sql, luis.cuentaId, hotelA.empresaId), sql).toBe(
        SIN_PERMISO,
      );
  });
});

describe('las funciones con datos torcidos', () => {
  it('abrir exige el hash vigente, la persona de esa sede y que no administre', async () => {
    const [pin] = await consultar<{ hash: string }>(
      'SELECT hash FROM plataforma.pines WHERE cuenta_id = $1',
      [luis.cuentaId],
    );
    expect(pin?.hash).toMatch(/^\$argon2id\$/);
    for (const sql of [
      abrir(FALSO),
      abrir(''),
      abrir(pin!.hash, hotelA.miembroId),
      abrir(pin!.hash, hotelA.administrador.miembroId),
      abrir(pin!.hash, hotelB.recepcion.miembroId),
      // Con todo en regla pero sin haber contado antes el intento: tampoco.
      abrir(pin!.hash),
    ])
      expect(await probar('gesthor_sesion', sql), sql).toEqual([]);
    expect(await vivasConPin(luis.cuentaId)).toBe(0);
  });

  it('guardar un PIN sin contexto, en otra empresa o con otra contraseña: no guarda nada', async () => {
    const antes = await fotoPines();
    const sql = `SELECT plataforma.guardar_mi_pin('${FALSO}', '${FALSO}') AS hecho`;
    for (const [usuario, empresa] of [
      ['', ''],
      [luis.cuentaId, ''],
      [luis.cuentaId, hotelB.empresaId],
      [luis.cuentaId, hotelA.empresaId],
    ] as const)
      expect(await probar('gesthor_sesion', sql, usuario, empresa)).toEqual([{ hecho: false }]);
    expect(await fotoPines()).toEqual(antes);
  });
});

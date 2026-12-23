import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { firmar, mandar, RUTA, texto } from './apoyo-avisos-wompi';
import { consultar } from './apoyo-habitaciones';
import { quitarOperadores } from './apoyo-oferta';
import {
  comoRol,
  duenaNueva,
  fotoOrden,
  ordenConPago,
  publicarVenta,
  rechaza,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Colar un aviso sin ser el Worker, o averiguar de quién es un pago (#76, ADR-0010 y ADR-0021). */
const { hotelB } = inject('entorno');
let venta: Venta;
let t: string;
const estadoDe = async (ordenId: string) => (await ver(t, ordenId)).json?.estado;

usarIpsDesde(100);
beforeAll(async () => {
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  t = await duenaNueva();
});
afterAll(async () => {
  await quitarOperadores();
});

describe('la firma', () => {
  it('ausente, rota, ajena, vieja o de otra petición: 401 y la orden sigue igual', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const cuerpo = texto(transaccion('APPROVED', referencia));
    const antes = await fotoOrden(ordenId);
    const buena = await firmar(cuerpo);
    const malas: Record<string, string | undefined> = {
      ausente: undefined,
      vacía: '',
      'dos juntas': `${buena}, ${buena}`,
      'sin hmac': buena.replace(/v1=.*/, `v1=${'0'.repeat(64)}`),
      'otro emisor': await firmar(cuerpo, { emisor: 'salud-borde' }),
      'llave de otro Worker': await firmar(cuerpo, { llaveDe: 'salud-borde' }),
      'otro maestro': await firmar(cuerpo, { maestro: 'z'.repeat(64) }),
      'otro cuerpo': await firmar(cuerpo, { cuerpo: texto('otra') }),
      'otra ruta': await firmar(cuerpo, { ruta: '/api/v1/salud/borde' }),
      'con consulta': await firmar(cuerpo, { ruta: `${RUTA}?a=1` }),
      'otro método': await firmar(cuerpo, { metodo: 'PUT' }),
      'otro destino': await firmar(cuerpo, { destino: 'salud-borde' }),
      vencida: await firmar(cuerpo, { atraso: 400 }),
      futura: await firmar(cuerpo, { atraso: -400 }),
    };
    for (const [muestra, firma] of Object.entries(malas))
      rechaza(await mandar(cuerpo, firma), 401, muestra);
    rechaza(await mandar(cuerpo, buena, `${RUTA}?x=1`), 401, 'ruta con consulta de más');
    const conSesion = { cabeceras: { Authorization: `Bearer ${t}` }, crudo: cuerpo };
    rechaza(await pedir('POST', RUTA, { ...conSesion, desde: ipNueva() }), 401, 'con sesión');
    expect(await fotoOrden(ordenId)).toEqual(antes);
  });

  it('una firma sirve una sola vez, también en paralelo', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const cuerpo = texto(transaccion('DECLINED', referencia));
    const firma = await firmar(cuerpo);
    const rs = await Promise.all(Array.from({ length: 8 }, () => mandar(cuerpo, firma)));
    expect(rs.map((r) => r.estado).sort()).toEqual([200, ...Array<number>(7).fill(401)]);
    rechaza(await mandar(cuerpo, firma), 401, 'repetida');
    expect(await estadoDe(ordenId)).toBe('pendiente');
  });

  it('bien firmado, un cuerpo hostil da 400 y nada interno', async () => {
    const hostiles = [
      '{',
      '[]',
      'null',
      '{"__proto__":{"transaccionId":"a"}}',
      texto(1),
      texto(['a']),
    ];
    for (const id of ['', '../x', 'a?b', 'á', 'a\n', "' OR 1=1--", 'a'.repeat(65)])
      hostiles.push(texto(id));
    hostiles.push(JSON.stringify({ transaccionId: 'a', empresaId: hotelB.empresaId }));
    for (const cuerpo of hostiles)
      rechaza(await mandar(cuerpo, await firmar(cuerpo)), 400, cuerpo.slice(0, 60));
  });
});

it('referencias_pago no la lee ni la escribe ningún rol de la API, y la función pide la referencia', async () => {
  const { referencia } = await ordenConPago(t, venta);
  const tabla = 'plataforma.referencias_pago';
  const ids = `'${hotelB.empresaId}', '${randomUUID()}', '${hotelB.sedeId}', '${randomUUID()}'`;
  const buscar = (r: string) => `SELECT * FROM plataforma.pago_por_referencia(${r})`;
  for (const rol of ['gesthor_app', 'gesthor_sesion', 'gesthor_worker', 'gesthor_lectura'])
    for (const sql of [
      `SELECT * FROM ${tabla}`,
      `INSERT INTO ${tabla} VALUES ('gta-x', ${ids})`,
      `UPDATE ${tabla} SET empresa_id = '${hotelB.empresaId}'`,
      `DELETE FROM ${tabla}`,
      `TRUNCATE ${tabla}`,
      ...(rol === 'gesthor_app' ? [] : [buscar(`'${referencia}'`)]),
    ])
      expect(await comoRol(rol, hotelB.empresaId, sql), `${rol}: ${sql}`).toBe('42501');
  const miembros = await consultar(
    `SELECT rolname FROM pg_roles WHERE rolname LIKE 'gesthor%' AND rolname NOT IN ('gesthor', 'gesthor_cobros')
        AND pg_has_role(oid, 'gesthor_cobros', 'MEMBER')`,
    [],
  );
  expect(miembros, 'roles que pueden volverse gesthor_cobros').toEqual([]);
  for (const comodin of ["'%'", "'gta-%'", "''", 'NULL'])
    expect(await comoRol('gesthor_app', hotelB.empresaId, buscar(comodin))).toEqual([]);
});

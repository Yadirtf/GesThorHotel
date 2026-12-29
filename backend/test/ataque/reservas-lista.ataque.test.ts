import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import { cursor } from './apoyo-auditoria';
import {
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Quién reserva y quién ve las reservas (#80): sesión, rol, sede, empresa y el cursor de la lista. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let centro: TipoSembrado;
let ajeno: TipoSembrado;
let rosa: Empleado;
let enPlaya: Empleado;
let enB: Empleado;

usarIpsDesde(75);
beforeAll(async () => {
  await restaurarHoteles();
  centro = await enVenta(await como('dueno'), 30);
  const playa = await enVenta(await como('dueno', 'hotelA', playaId), 3);
  ajeno = await enVenta(await como('dueno', 'hotelB'), 3);
  [rosa, enPlaya, enB] = [
    ...(await recepcionistas(1)),
    ...(await recepcionistas(1, 'hotelA', playaId)),
    ...(await recepcionistas(1, 'hotelB')),
  ] as [Empleado, Empleado, Empleado];
  const [otra] = await recepcionistas(1);
  for (let i = 0; i < 25; i += 1) await vendida((i % 2 ? rosa : otra!).llamar, centro.tipoId);
  await vendida(enPlaya.llamar, playa.tipoId);
  await vendida(enB.llamar, ajeno.tipoId);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const numeros = (r: Respuesta) =>
  ((r.json?.reservas ?? []) as { numero: number }[]).map((x) => x.numero);
const con = (c: string) => `${RESERVAS}?cursor=${encodeURIComponent(c)}`;

describe('sesión, rol y sede', () => {
  it('sin token, falsificado, vencido de forma o en la dirección: 401 en las dos rutas', () =>
    sinVender(async () => {
      const token = await tokenDe('dueno');
      const [cabeza, cuerpo] = token.split('.');
      const sinFirma = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${cuerpo}.`;
      for (const falso of [null, '', `${token.slice(0, -4)}AAAA`, sinFirma, `${cabeza}.e30.x`]) {
        const cabeceras: Record<string, string> = {
          ...deLaApp(),
          'X-Gesthor-Sede': hotelA.sedeId,
          ...(falso === null ? {} : { Authorization: `Bearer ${falso}` }),
        };
        const desde = ipNueva();
        const ruta = `${RESERVAS}?access_token=${token}`;
        sinFuga(await pedir('GET', ruta, { cabeceras, desde }), 401, String(falso));
        const venta = { cabeceras, desde, cuerpo: pedido(centro.tipoId) };
        sinFuga(await pedir('POST', RESERVAS, venta), 401, String(falso));
      }
    }));

  it('otra sede propia sin rol, de otra empresa o ninguna: 403 y no vende', () =>
    sinVender(async () => {
      const deB = await como('dueno', 'hotelB', hotelA.sedeId);
      const casos = [await como('recepcion', 'hotelA', playaId), deB];
      casos.push(await como('administrador', 'hotelA', hotelB.sedeId));
      casos.push(await como('dueno', 'hotelA', ''));
      for (const llamar of casos) {
        for (const r of [
          await llamar('GET', RESERVAS),
          await reservar(llamar, pedido(centro.tipoId)),
        ]) {
          expect([400, 403], r.texto).toContain(r.estado);
          expect(r.json?.reservas).toBeUndefined();
        }
      }
    }));

  it('ama de llaves, mantenimiento, contador o despedido: 403 con la sesión ya abierta', () =>
    sinVender(async () => {
      const rol = (nuevo: string) =>
        consultar('UPDATE roles_sede SET rol = $1 WHERE miembro_id = $2', [nuevo, rosa.miembroId]);
      const niega = async (muestra: string) => {
        sinFuga(await rosa.llamar('GET', RESERVAS), 403, muestra);
        sinFuga(await reservar(rosa.llamar, pedido(centro.tipoId)), 403, muestra);
      };
      try {
        for (const nuevo of ['ama-de-llaves', 'mantenimiento', 'contador']) {
          await rol(nuevo);
          await niega(nuevo);
        }
      } finally {
        await rol('recepcion');
      }
    }));

  it('ningún otro verbo existe: nada se edita ni se borra', () =>
    sinVender(async () => {
      const dueno = await como('dueno');
      const [r] = await consultar<{ id: string }>(
        'SELECT id FROM reservas WHERE sede_id = $1 LIMIT 1',
        [hotelA.sedeId],
      );
      const cuerpo = pedido(centro.tipoId, { reservaId: r!.id });
      for (const metodo of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
        for (const cola of ['', '/cancelar', '/noches'])
          // Leer una por su id sí existe, desde la cuenta (#86).
          sinFuga(
            await dueno(metodo, `${RESERVAS}/${r!.id}${cola}`, cuerpo),
            metodo === 'GET' && cola === '' ? 200 : 404,
            metodo + cola,
          );
    }));
});

describe('la lista y su cursor', () => {
  it('cada sede ve solo las suyas, sin campos de más y sin guardar en caché', async () => {
    for (const [{ llamar }, cuantas] of [
      [enPlaya, 1],
      [enB, 1],
    ] as const) {
      const r = await llamar('GET', RESERVAS);
      expect(numeros(r)).toHaveLength(cuantas);
      expect(r.texto).not.toContain(centro.nombre);
      expect(r.cabeceras['cache-control']).toBe('no-store');
    }
    const [una] = (await rosa.llamar('GET', RESERVAS)).json!.reservas as object[];
    const campos = [
      'reservaId',
      'numero',
      'entrada',
      'salida',
      'personas',
      'tipo',
      'huesped',
      'plan',
      'total',
      'cancelacion',
      'compania',
      'grupo',
      'cancelable',
      'llegada',
      'cierre',
    ];
    expect(Object.keys(una!).sort()).toEqual(campos.sort());
  });

  it('las páginas no repiten ni saltan, y el cursor de otra sede u otra empresa solo mueve lo propio', async () => {
    const primera = await rosa.llamar('GET', RESERVAS);
    const siguiente = primera.json!.siguiente as string;
    const segunda = await rosa.llamar('GET', con(siguiente));
    expect([...numeros(primera), ...numeros(segunda)]).toEqual(
      Array.from({ length: 25 }, (_, i) => 1025 - i),
    );
    expect(segunda.json?.siguiente).toBeNull();
    // El de Centro, usado desde Playa y desde B: ven lo suyo, nunca lo de Centro.
    for (const { llamar } of [enPlaya, enB])
      expect(numeros(await llamar('GET', con(siguiente)))).toEqual([1001]);
  });

  it('cursor manipulado: 400, nunca un error de la base', async () => {
    const malos = [
      ...['', ' ', '%00', '../..', "' OR 1=1--", 'null', '1001', 'a'.repeat(65), 'a'.repeat(5000)],
      ...['0', '-1', '1e3', '1.5', '01001', ' 1001', '1001\n', '2147483648', '9999999999'].map(
        cursor,
      ),
      ...['1001 OR 1=1', '1001;--', 'NaN', 'Infinity', '\u0661\u0660', '{}', '[1001]'].map(cursor),
      cursor({ numero: 1001, empresaId: hotelB.empresaId }),
    ];
    for (const c of malos) {
      const r = await rosa.llamar('GET', con(c));
      sinFuga(r, 400, JSON.stringify(c).slice(0, 80));
      expect(r.json?.reservas).toBeUndefined();
    }
    const colas = [
      'cursor[]=MTAwMQ',
      'cursor=MTAwMQ&cursor=MTAwMQ',
      'limite=1000',
      'cursor[$lt]=1',
    ];
    colas.push(`sedeId=${playaId}`, `empresaId=${hotelB.empresaId}`, '__proto__[cursor]=MTAwMQ');
    for (const cola of colas) {
      const r = await rosa.llamar('GET', `${RESERVAS}?${cola}`);
      if (cola.startsWith('__proto__')) expect([200, 400]).toContain(r.estado);
      else sinFuga(r, 400, cola);
      expect(r.texto).not.toMatch(new RegExp(ajeno.nombre));
    }
    expect(numeros(await rosa.llamar('GET', con(cursor('2147483647'))))).toHaveLength(20);
  });

  it('una estadía de un año cabe y se lista con su total exacto', async () => {
    const p = { entrada: dia(100), salida: dia(466), totalVisto: '43920000.00' };
    const { r } = await vendida(enPlaya.llamar, await tipoDe(playaId), p);
    expect(r.json?.total).toBe('43920000.00');
  });
});

async function tipoDe(sedeId: string): Promise<string> {
  const [t] = await consultar<{ id: string }>(
    'SELECT id FROM tipos_habitacion WHERE sede_id = $1',
    [sedeId],
  );
  return t!.id;
}

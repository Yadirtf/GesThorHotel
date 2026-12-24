import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  GRUPOS,
  habitaciones,
  pedidoGrupo,
  sinFuga,
  vendido,
  ver,
} from './apoyo-grupos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuántos grupos se pueden vender y ver por cuenta (#93), y cuánto tarda el más grande. */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let tipo: TipoSembrado;

usarIpsDesde(10496);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await enVenta(await como('dueno'), 40);
  personal = await recepcionistas(8);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Cambiando de red en cada intento, como quien quiere saltarse el límite por IP. */
async function rotando(e: Empleado, n: number, intento: (llamar: Llamar) => Promise<Respuesta>) {
  const rs: Respuesta[] = [];
  for (let i = 0; i < n; i += 1) rs.push(await intento(conToken(e.token, hotelA.sedeId)));
  return rs;
}

describe('topes por cuenta', () => {
  it('crear y agregar comparten 10 por minuto; otra cuenta y las reservas sueltas siguen', async () => {
    const [abusa, otra] = personal as [Empleado, Empleado];
    let i = 0;
    const rs = await rotando(abusa, 14, (llamar) =>
      (i += 1) % 2 ? crear(llamar, {}) : agregar(llamar, randomUUID(), {}),
    );
    expect(estados(rs)).toEqual({ 400: 10, 429: 4 });
    for (const r of rs.filter((x) => x.estado === 429)) {
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    sinFuga(await reservar(abusa.llamar, pedido(tipo.tipoId)), 201, 'suelta');
    await vendido(otra.llamar, tipo.tipoId);
  });

  it('el 429 dice cuánto esperar (Retry-After)', async () => {
    const rs = await rotando(personal[2]!, 11, (llamar) => crear(llamar, {}));
    const frenada = rs.at(-1)!;
    expect(frenada.estado).toBe(429);
    expect(Number(frenada.cabeceras['retry-after'])).toBeGreaterThan(0);
  });

  it('listar y abrir: 60 por minuto cada uno', async () => {
    const e = personal[3]!;
    const { p } = await vendido(e.llamar, tipo.tipoId);
    const listas = await rotando(e, 63, (llamar) => llamar('GET', GRUPOS));
    expect(estados(listas)).toEqual({ 200: 60, 429: 3 });
    const vistas = await rotando(e, 63, (llamar) => ver(llamar, p.grupoId));
    expect(estados(vistas)).toEqual({ 200: 60, 429: 3 });
  });
});

describe('tamaño y tiempo', () => {
  it('veinte habitaciones por 366 noches: en menos de 3 s, sin tumbar la venta de los demás', async () => {
    const lista = habitaciones(tipo.tipoId, 20);
    const largo = pedidoGrupo(lista, {
      entrada: dia(200),
      salida: dia(566),
      totalVisto: `${120_000 * 366 * 20}.00`,
    });
    const inicio = performance.now();
    const [grande, ...sueltas] = await Promise.all([
      crear(personal[4]!.llamar, largo),
      ...Array.from({ length: 5 }, () => reservar(personal[5]!.llamar, pedido(tipo.tipoId))),
    ]);
    expect(performance.now() - inicio).toBeLessThan(3_000);
    sinFuga(grande, 201, 'el más grande');
    expect(grande.json?.total).toBe('878400000.00');
    expect(estados(sueltas)).toEqual({ 201: 5 });
  });

  it('con 60 grupos la lista trae 50 y dice que hay más; con miles terminados sigue rápida', async () => {
    const { empresaId, sedeId } = hotelA;
    await consultar(
      `WITH g AS (INSERT INTO grupos (empresa_id, sede_id, id, numero)
              SELECT $1, $2, gen_random_uuid(), 1000 + i FROM generate_series(1, 3000) i
              RETURNING id, numero),
       r AS (INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica, grupo_id)
             SELECT $1, $2, gen_random_uuid(), 100000 + numero, $3, 2, 1, id FROM g
             RETURNING id, numero - 101001 AS i),
       e AS (SELECT id, ($4::uuid[])[1 + i % 40] AS hab,
                    CASE WHEN i < 60 THEN $5::date + 600 + i / 40 ELSE $5::date - 2 - i / 40 END AS noche FROM r),
       n AS (INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
             SELECT $1, $2, id, noche, 120000 FROM e)
       INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
       SELECT $1, $2, gen_random_uuid(), hab, noche, noche + 1, id FROM e`,
      [empresaId, sedeId, tipo.tipoId, tipo.ids, dia(0)],
    );
    await consultar('ANALYZE reservas, noches_reserva, estadias, grupos', []);
    const inicio = performance.now();
    const r = await personal[6]!.llamar('GET', GRUPOS);
    expect(performance.now() - inicio).toBeLessThan(500);
    sinFuga(r, 200, 'lista');
    expect(r.json?.hayMas).toBe(true);
    expect(r.json?.grupos).toHaveLength(50);
  });
});

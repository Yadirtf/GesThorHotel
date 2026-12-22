import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { buscar as cotizar, dia, sinFuga, type TipoSembrado } from './apoyo-disponibilidad';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import {
  buscar,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto se puede pedir, cuánto tarda y qué queda en el registro (#80). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let tipo: TipoSembrado;
let personal: Empleado[];
let leidoA: Leido;
let leidoB: Leido;

usarIpsDesde(100);
beforeAll(async () => {
  await limpiarHuespedes();
  await restaurarHoteles();
  leidoA = await ponerContacto('hotelA');
  leidoB = await ponerContacto('hotelB');
  tipo = await enVenta(await como('dueno'), 40);
  personal = await recepcionistas(8);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando(
  { token }: Empleado,
  veces: number,
  intento: (llamar: Llamar) => Promise<Respuesta>,
): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, hotelA.sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => intento(llamar)))));
  }
  return rs;
}
const mediana = (xs: number[]): number => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
async function cronometrar(trabajo: () => Promise<Respuesta>): Promise<[number, Respuesta]> {
  const inicio = performance.now();
  const r = await trabajo();
  return [performance.now() - inicio, r];
}

describe('topes por cuenta', () => {
  it('ver la lista: 60 por minuto aunque cambie de red', async () => {
    const rs = await rotando(personal[0]!, 70, (llamar) => llamar('GET', RESERVAS));
    expect(estados(rs)).toEqual({ 200: 60, 429: 10 });
    sinFuga(await reservar(personal[0]!.llamar, pedido(tipo.tipoId)), 201, 'vender sigue');
  });

  it('reservar: 20 por minuto y 120 por hora; un rechazo también cuenta y otra cuenta sigue', async () => {
    const [abusa, normal, otra] = personal.slice(1) as [Empleado, Empleado, Empleado];
    const muchas = await rotando(abusa, 130, (llamar) => reservar(llamar, {}));
    expect(estados(muchas)).toEqual({ 400: 20, 429: 110 });
    const algunas = await rotando(normal, 30, (llamar) => reservar(llamar, {}));
    expect(estados(algunas)).toEqual({ 400: 20, 429: 10 });
    for (const r of [...muchas, ...algunas].filter((x) => x.estado === 429)) {
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    sinFuga(await reservar(otra.llamar, pedido(tipo.tipoId)), 201, 'otra cuenta');
    // Pasado el minuto vuelve quien solo gastó ese; quien pasó de 120 espera la hora.
    await esperar(61_000);
    const vuelve = async (e: Empleado) =>
      (await reservar(conToken(e.token, hotelA.sedeId), {})).estado;
    expect([await vuelve(normal), await vuelve(abusa)]).toEqual([400, 429]);
  }, 120_000);
});

describe('tiempos', () => {
  it('no se distingue un huésped de otra empresa de uno inventado', async () => {
    const ajeno = await sembrarFicha('hotelB', leidoB);
    const tiempos: Record<'ajeno' | 'inventado', number[]> = { ajeno: [], inventado: [] };
    const [e] = await recepcionistas(1);
    const [f] = await recepcionistas(1);
    for (let i = 0; i < 38; i += 1) {
      const cual = i % 2 ? 'ajeno' : 'inventado';
      const huespedId = cual === 'ajeno' ? ajeno.huespedId : randomUUID();
      const { llamar } = i < 19 ? e! : f!;
      const [ms, r] = await cronometrar(() => reservar(llamar, pedido(tipo.tipoId, { huespedId })));
      sinFuga(r, 409, cual);
      tiempos[cual].push(ms);
    }
    const diferencia = Math.abs(mediana(tiempos.ajeno) - mediana(tiempos.inventado));
    expect(diferencia).toBeLessThan(15);
  });

  it('con 5.000 reservas en la sede, vender, cotizar y listar responden en menos de un segundo', async () => {
    const { empresaId, sedeId } = hotelA;
    // Reparte 5.000 estadías de una noche entre las habitaciones, a partir de dentro de 100 días.
    await consultar(
      `WITH g AS (SELECT gen_random_uuid() AS id, i, ($4::uuid[])[1 + i % 40] AS hab,
                         $5::date + i / 40 AS noche FROM generate_series(0, 4999) i),
       r AS (INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
             SELECT $1, $2, id, 10000 + i, $3, 2, 1 FROM g),
       n AS (INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
             SELECT $1, $2, id, noche, 120000 FROM g)
       INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
       SELECT $1, $2, gen_random_uuid(), hab, noche, noche + 1, id FROM g`,
      [empresaId, sedeId, tipo.tipoId, tipo.ids, dia(100)],
    );
    // Como hace autovacuum: sin estadísticas la lista elige un plan que recorre todas las estadías de la sede.
    await consultar('ANALYZE reservas, noches_reserva, estadias', []);
    const { llamar } = personal[4]!;
    for (const [muestra, estado, trabajo] of [
      ['vender', 201, () => reservar(llamar, pedido(tipo.tipoId))],
      ['lista', 200, () => llamar('GET', RESERVAS)],
      ['un año lleno', 200, () => llamar('GET', cotizar(dia(100), dia(130)))],
    ] as const) {
      const [ms, r] = await cronometrar(trabajo);
      sinFuga(r, estado, muestra);
      expect(ms, muestra).toBeLessThan(1000);
    }
  });
});

describe('lo que queda escrito', () => {
  it('ni el registro ni el evento guardan nombre, documento, celular o precio dicho', async () => {
    const { llamar } = personal[5]!;
    const f = await registrar(llamar, leidoA, { nombres: 'Zenobia', apellidos: 'Reservada' });
    const { numero } = f.documento!;
    sinFuga(await buscar(llamar, numero), 200, 'buscar');
    const { p, r } = await vendida(llamar, tipo.tipoId, { huespedId: f.huespedId });
    expect(r.json?.huesped).toBe('Zenobia Reservada');
    sinFuga(await reservar(llamar, { ...p, totalVisto: '1.00' }), 409, 'otro cuerpo');
    sinFuga(await reservar(llamar, { ...p, notas: 'Zenobia' }), 400, 'campo de más');
    const datos = new RegExp(`Zenobia|Reservada|${numero}|${f.telefono}`);
    expect(registroDesde(marca)).not.toMatch(datos);
    const eventos = await consultar<{ carga: Record<string, unknown> }>(
      `SELECT carga FROM plataforma.outbox WHERE carga->>'reservaId' = $1`,
      [p.reservaId],
    );
    expect(eventos).toHaveLength(1);
    expect(JSON.stringify(eventos)).not.toMatch(datos);
    expect(eventos[0]!.carga).toMatchObject({ huespedId: f.huespedId, total: '240000.00' });
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});

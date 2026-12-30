import { afterAll, beforeAll, beforeEach, expect, inject, it } from 'vitest';
import {
  AYER,
  cerradoHasta,
  cerrar,
  limpiarCierres,
  llegadasDe,
  noche,
  type Pendiente,
  reservada,
  salidasDe,
  sinCerrar,
  sinCierres,
  sinFuga,
  ver,
} from './apoyo-cierre';
import { cargar } from './apoyo-folios';
import { consultar, estados } from './apoyo-habitaciones';
import {
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  revocar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, entraHoy, limpiasEnVenta } from './apoyo-llegadas';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { quienesSalen, salio } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Lo que el cierre cuenta de más, sus topes, y que no cerrar nunca no detenga al hotel (#109, ADR-0042). */
const { hotelA } = inject('entorno');
const RESERVA = ['entrada', 'habitacion', 'huesped', 'numero', 'reservaId', 'salida'];
let dueno: Llamar;
let rosa: Empleado;
let t: Awaited<ReturnType<typeof limpiasEnVenta>>;
let contacto: Leido;

usarIpsDesde(54272);
beforeAll(async () => {
  await limpiarCierres();
  await limpiarHuespedes();
  dueno = await como('dueno');
  rosa = (await recepcionistas(1))[0]!;
  t = await limpiasEnVenta(dueno, 6);
  contacto = await ponerContacto('hotelA');
});
afterAll(async () => {
  await despedir();
  await limpiarCierres();
  await limpiarHuespedes();
});
beforeEach(async () => {
  await sinCierres();
});

/** De esa persona, sin pasar por la venta. */
async function aNombreDe(habitacion: number, huespedId: string, desde = -1, hasta = 1) {
  const id = await reservada(hotelA.empresaId, t.ids[habitacion]!, desde, hasta);
  await consultar('UPDATE reservas SET huesped_id = $2 WHERE id = $1', [id, huespedId]);
  return id;
}
const suya = (lista: Pendiente[], id: string) => lista.find((p) => p.reservaId === id);

it('quien retiró su autorización no se nombra, ni por no llegar ni por no salir, cuando su estadía ya terminó', async () => {
  const [ana, luz] = [
    await sembrarFicha('hotelA', contacto),
    await sembrarFicha('hotelA', contacto),
  ];
  await consultar("UPDATE huespedes SET nombres = 'Retirada Secreta' WHERE id = $1", [
    ana.huespedId,
  ]);
  const falta = await aNombreDe(0, ana.huespedId, -3, -1);
  const sigue = await aNombreDe(1, ana.huespedId, -3, 1);
  await alojada(rosa.llamar, sigue, { yaEstaba: true, huespedId: ana.huespedId });
  const deLuz = await aNombreDe(2, luz.huespedId);
  // Debía irse anoche: se corre la salida, que la base no deja mover por la API.
  await consultar(
    `WITH r AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS v)
     UPDATE estadias SET salida = $2 WHERE reserva_id = $1 AND (SELECT v FROM r) = 'replica'`,
    [sigue, AYER],
  );
  await consultar('DELETE FROM noches_reserva WHERE reserva_id = $1 AND fecha >= $2', [
    ...[sigue, AYER],
  ]);
  const antes = await ver(rosa.llamar);
  expect(suya(llegadasDe(antes), falta)?.huesped).toContain('Retirada Secreta');
  expect(suya(salidasDe(antes), sigue)?.huesped).toContain('Retirada Secreta');
  sinFuga(await revocar(dueno, ana.huespedId), 200, 'revocar');
  for (const r of [await ver(rosa.llamar), await cerrar(rosa.llamar)]) {
    sinFuga(r, 200, 'después');
    expect(suya(llegadasDe(r), falta)?.huesped).toBeNull();
    expect(suya(salidasDe(r), sigue)?.huesped).toBeNull();
    expect(suya(llegadasDe(r), deLuz)?.huesped).toContain('Sembrada');
    expect(r.texto).not.toContain('Secreta');
    for (const dato of [ana.telefono, luz.telefono, ana.huespedId, luz.huespedId])
      expect(r.texto).not.toContain(dato);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    expect(Object.keys(salidasDe(r)[0]!).sort()).toEqual(RESERVA);
    expect(Object.keys(llegadasDe(r)[0]!).sort()).toEqual(
      [...RESERVA, 'conSenales', 'noLlego'].sort(),
    );
  }
});

it('de las cajas dice de quién y desde cuándo, nunca cuánto; y del consumo, solo que hay', async () => {
  await consultar(
    `INSERT INTO turnos_caja (empresa_id, sede_id, id, abierto_por, base, abierto_en)
     VALUES ($1, $2, gen_random_uuid(), $3, 73219, ($4::text || ' America/Bogota')::timestamptz)`,
    [hotelA.empresaId, hotelA.sedeId, rosa.cuentaId, `${AYER} 20:00`],
  );
  const id = await reservada(hotelA.empresaId, t.ids[3]!);
  sinFuga(
    await cargar(rosa.llamar, id, {
      ...{ movimientoId: crypto.randomUUID(), concepto: 'Vino caro', monto: '61873.00' },
    }),
    ...([200, 'consumo'] as const),
  );
  for (const r of [await ver(rosa.llamar), await cerrar(rosa.llamar)]) {
    const cajas = r.json?.cajas as { persona: string }[];
    expect(cajas.map((c) => Object.keys(c).sort())).toEqual([['abiertaEn', 'persona']]);
    expect(r.texto).not.toMatch(/73219|61873|Vino|esperado|"base"/);
    expect(r.texto).not.toContain(rosa.cuentaId);
    expect(suya(llegadasDe(r), id)?.conSenales).toBe(true);
  }
});

it('con más de un año sin cerrar se vende, se recibe, se cobra y se despide igual', async () => {
  await cerradoHasta(hotelA, noche(-800));
  const salen = await quienesSalen(dueno, 2);
  const { id } = await salen.pagada(rosa.llamar);
  await salio(rosa.llamar, id);
  const nueva = await entraHoy(rosa.llamar, t.tipoId, t.ids[4]!);
  await alojada(rosa.llamar, nueva);
  expect((await ver(rosa.llamar)).json).toMatchObject({
    ...{ ultimoCerrado: noche(-800), porCerrar: { desde: noche(-799), hasta: noche(-434) } },
  });
});

it('y con el día recién cerrado también: cerrar no congela nada', async () => {
  const salen = await quienesSalen(dueno, 1);
  sinFuga(await cerrar(rosa.llamar), 200, 'cerrar');
  const { id } = await salen.pagada(rosa.llamar);
  await salio(rosa.llamar, id);
  await alojada(rosa.llamar, await entraHoy(rosa.llamar, t.tipoId, t.ids[5]!));
});

it('60 consultas y 10 cierres por minuto y por cuenta, desde cualquier red; a otra no la frenan', async () => {
  const [ana, luz] = (await recepcionistas(2)) as [Empleado, Empleado];
  const rafaga = (n: number, una: (l: Llamar) => Promise<Respuesta>) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, () =>
      conToken(ana.token, hotelA.sedeId),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!)));
  };
  await sinCerrar(async () => {
    const vistas = await rafaga(70, ver);
    expect(estados(vistas)).toEqual({ 200: 60, 429: 10 });
    const cierres = await rafaga(15, (l) => cerrar(l, {}));
    expect(estados(cierres)).toEqual({ 400: 10, 429: 5 });
    for (const r of [...vistas, ...cierres].filter((x) => x.estado === 429)) {
      sinFuga(r, 429, 'tope');
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
      expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    }
  });
  sinFuga(await ver(luz.llamar), 200, 'otra cuenta');
  sinFuga(await cerrar(luz.llamar), 200, 'otra cuenta');
});

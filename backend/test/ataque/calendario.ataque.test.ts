import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { deDispositivo, entrarCon, envejecer, marcado, sidDe } from './apoyo-dispositivos';
import { personalCon } from './apoyo-estados';
import { consultar, limpio } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { conToken, despedir, enVenta, recepcionistas, RESERVAS, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';
import { correrEstadias } from '../integracion/rls/sembrar-estadia';

/** Ver el calendario (#85): quién puede, qué sede enseña, qué nombres salen y hasta dónde llega el PIN. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
const CALENDARIO = '/api/v1/calendario';
let dueno: Llamar;
let recepcion: Llamar;
let enB: Llamar;
let tipoId: string;

interface Estadia {
  readonly reservaId: string;
  readonly numero: number;
  readonly huesped: string | null;
}
const ver = (llamar: Llamar, consulta = '') => llamar('GET', `${CALENDARIO}${consulta}`);
const desdeEl = (n: number, noches = 1) => `?desde=${dia(n)}&noches=${noches}`;
const estadias = (r: Respuesta): Estadia[] =>
  ((r.json?.habitaciones ?? []) as { estadias: Estadia[] }[]).flatMap((h) => h.estadias);
/** Corre una venta a otras noches, como superusuario: la API no vende hacia atrás. */
const correr = (reservaId: string, entrada: number, salida: number) =>
  consultar(correrEstadias('reserva_id'), [reservaId, dia(entrada), dia(salida)]);

usarIpsDesde(768);
beforeAll(async () => {
  await limpiarPines();
  await limpiarHuespedes();
  await restaurarHoteles();
  dueno = await como('dueno');
  ({ tipoId } = await enVenta(dueno, 6));
  recepcion = (await recepcionistas(1))[0]!.llamar;
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await restaurarHoteles();
  await limpiarHuespedes();
});

describe('quién lo ve', () => {
  it('sin token, con uno falso o solo con la cookie: 401', async () => {
    const { token, refresh } = await entrarCon(hotelA.recepcion);
    const [cabeza, , firma] = token.split('.');
    const carga = Buffer.from(JSON.stringify({ sub: 'x', exp: 9_999_999_999 })).toString(
      'base64url',
    );
    for (const cabeceras of [
      {},
      { Authorization: 'Bearer x' },
      { Authorization: `Bearer ${token.slice(0, -4)}AAAA` },
      { Authorization: `Bearer ${cabeza}.${carga}.${firma}` },
      { ...deLaApp(), Cookie: `__Host-gesthor_sesion=${refresh}` },
    ] as Record<string, string>[]) {
      const r = await pedir('GET', CALENDARIO, {
        cabeceras: { ...cabeceras, 'X-Gesthor-Sede': hotelA.sedeId },
        desde: ipNueva(),
      });
      sinFuga(r, 401, JSON.stringify(cabeceras).slice(0, 60));
    }
  });

  it('sin permiso de reservas, en otra sede o con el token de otra empresa: 403', async () => {
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const)
      sinFuga(await ver((await personalCon(rol)).llamar), 403, rol);
    const [ana] = await recepcionistas(1);
    for (const sede of [playaId, hotelB.sedeId, '', `${hotelA.sedeId},${playaId}`, `' OR 1=1--`])
      sinFuga(await ver(conToken(ana!.token, sede)), 403, sede);
    const [ajena] = await recepcionistas(1, 'hotelB');
    sinFuga(await ver(conToken(ajena!.token, hotelA.sedeId)), 403, 'otra empresa');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [ana!.miembroId]);
    sinFuga(await ver(ana!.llamar), 403, 'rol recién quitado');
  });

  it('cada sede ve lo suyo, aunque otra empresa tenga los mismos identificadores', async () => {
    const enPlaya = await como('dueno', 'hotelA', playaId);
    const a = await enVenta(dueno, 1);
    const b = await enVenta(await como('dueno', 'hotelB'), 1, a);
    const p = await enVenta(enPlaya, 1);
    const suya = await vendida(enB, b.tipoId, { habitacionId: b.ids[0] });
    const dePlaya = await vendida(enPlaya, p.tipoId);
    const [centro, playa, ajeno] = [await ver(recepcion), await ver(enPlaya), await ver(enB)];
    for (const r of [centro, playa, ajeno]) {
      limpio(r, 200, 'ver');
      expect(r.cabeceras['cache-control']).toContain('no-store');
    }
    for (const id of [suya.p.reservaId, dePlaya.p.reservaId, b.nombre, p.nombre, p.ids[0]!])
      expect(centro.texto).not.toContain(id);
    expect(estadias(playa).map((e) => e.reservaId)).toEqual([dePlaya.p.reservaId]);
    expect(estadias(ajeno).map((e) => e.reservaId)).toEqual([suya.p.reservaId]);
  });
});

describe('qué nombres salen', () => {
  it('retirada la autorización: se ve hasta el día en que sale; después no, y cancelada tampoco', async () => {
    const leido = await ponerContacto('hotelA');
    const f = await registrar(recepcion, leido, { nombres: 'Zoraida', apellidos: 'Inventada' });
    const { p } = await vendida(recepcion, tipoId, { huespedId: f.huespedId });
    const nombre = async (consulta: string) => {
      const r = await ver(recepcion, consulta);
      limpio(r, 200, consulta);
      // Solo el nombre: ni documento, ni celular, ni el id con que se abre su ficha.
      for (const dato of [f.documento!.numero, f.telefono!, f.huespedId])
        expect(r.texto).not.toContain(dato);
      const suya = estadias(r).find((e) => e.reservaId === p.reservaId);
      if (!suya?.huesped) expect(r.texto).not.toContain('Zoraida');
      return suya ? suya.huesped : 'no está';
    };
    expect(await nombre(desdeEl(10))).toBe('Zoraida Inventada');
    sinFuga(await revocar(dueno, f.huespedId), 200, 'retirar');
    expect(await nombre(desdeEl(10))).toBe('Zoraida Inventada');
    await correr(p.reservaId, -2, 0);
    expect(await nombre(desdeEl(0))).toBe('Zoraida Inventada');
    await correr(p.reservaId, -3, -1);
    expect(await nombre(desdeEl(-3, 5))).toBeNull();
    await correr(p.reservaId, 10, 12);
    const cuerpo = { motivo: 'hotel', penalidadVista: '0.00' };
    const baja = await recepcion('POST', `${RESERVAS}/${p.reservaId}/cancelacion`, cuerpo);
    expect(baja.estado, baja.texto).toBeLessThan(300);
    expect(await nombre(desdeEl(8, 10))).toBe('no está');
  });
});

describe('con PIN', () => {
  it('solo de ayer a hoy+14 y su sede; ni lo que toca el borde se escapa; mirar no es uso', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    const conPin = conToken(token, hotelA.sedeId);
    const lejana = await vendida(recepcion, tipoId, { entrada: dia(14), salida: dia(16) });
    const vieja = await vendida(recepcion, tipoId, { entrada: dia(20), salida: dia(22) });
    await correr(vieja.p.reservaId, -4, -2);

    await envejecer(token, 14);
    for (const q of ['', desdeEl(-1, 15), desdeEl(0, 14), desdeEl(13), desdeEl(-1)]) {
      const r = await ver(conPin, q);
      limpio(r, 200, q);
      for (const { p } of [lejana, vieja]) expect(r.texto, q).not.toContain(p.reservaId);
    }
    for (const q of [
      ...[desdeEl(-2), desdeEl(-2, 14), desdeEl(-31, 31), desdeEl(-1, 16), desdeEl(0, 15)],
      ...[desdeEl(14), desdeEl(1).replace('&noches=1', ''), desdeEl(730, 31)],
    ]) {
      const r = await ver(conPin, q);
      sinFuga(r, 403, q);
      expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
      expect(r.json).not.toHaveProperty('habitaciones');
      limpio(await ver(recepcion, q), 200, `con contraseña ${q}`);
    }
    for (const sede of [playaId, hotelB.sedeId])
      sinFuga(await ver(conToken(token, sede)), 403, sede);
    const [s] = await consultar<{ hace: number }>(
      'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
      [sidDe(token)],
    );
    expect(s!.hace).toBeGreaterThanOrEqual(14 * 60);
    const soloCookie = await pedir('GET', CALENDARIO, {
      cabeceras: { Cookie: deDispositivo(caja.cookie), 'X-Gesthor-Sede': hotelA.sedeId },
      desde: ipNueva(),
    });
    sinFuga(soloCookie, 401, 'solo el equipo');
    await envejecer(token, 16.1);
    sinFuga(await ver(conPin), 401, 'sin uso');
  });
});

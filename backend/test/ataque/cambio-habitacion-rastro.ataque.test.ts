import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  FUGA_CAMBIO,
  limpiasDe,
  type Limpias,
  niega,
  pasar,
  paso,
  primero,
  sinFuga,
  ver,
} from './apoyo-cambio-habitacion';
import { conHoy } from './apoyo-auditoria';
import { dia } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { enSede } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Lo que se dice al cambiar de habitación y cuántas veces se puede por minuto (#103). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let dueno: Llamar;
let h: Limpias;
let turno = 0;
const alguien = (): Empleado => primero(personal.slice((turno = (turno + 1) % personal.length)));
const limpiar = async () => {
  await limpiarPines();
  await limpiarTraslados();
  await limpiarHuespedes();
};

usarIpsDesde(49664);
beforeAll(async () => {
  await limpiar();
  dueno = await como('dueno');
  h = await limpiasDe(dueno, 16);
  personal = await recepcionistas(6);
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

it('ni la respuesta, ni el evento, ni la actividad, ni el registro dicen quién es', async () => {
  const { huespedId, telefono } = await registrar(alguien().llamar, await ponerContacto('hotelA'));
  const { id, a } = await h.adentro(alguien().llamar, -1, 2, { huespedId });
  const [c, quien] = [h.libre(), alguien()];
  const vista = await ver(quien.llamar, id);
  const r = await paso(quien.llamar, id, c, { motivo: 'error-del-hotel' });
  expect(r.cabeceras['cache-control']).toBe('no-store');
  expect(r.json).toMatchObject({ reservaId: id, total: '360000.00', salida: dia(2) });
  const eventos = await consultar<{ carga: Record<string, unknown>; quien: string }>(
    `SELECT carga, usuario_id AS quien FROM plataforma.outbox
      WHERE tipo = 'reservas.habitacion-cambiada' AND carga->>'reservaId' = $1`,
    [id],
  );
  const { carga, quien: hizo } = primero(eventos);
  expect([eventos.length, hizo]).toEqual([1, quien.cuentaId]);
  expect(Object.keys(carga).sort()).toEqual(
    ['anterior', 'huespedId', 'motivo', 'nueva', 'numero', 'otroTipo', 'reservaId'].sort(),
  );
  expect(carga).toMatchObject({
    ...{ motivo: 'error-del-hotel', otroTipo: false },
    ...{ anterior: { habitacionId: a }, nueva: { habitacionId: c } },
  });
  const actividad = await dueno('GET', conHoy());
  sinFuga(actividad, 200, 'actividad');
  expect(actividad.texto).toContain('reservas.habitacion-cambiada');
  for (const texto of [r.texto, vista.texto, JSON.stringify(eventos), registroDesde(marca)])
    expect(texto).not.toContain(telefono ?? 'sin teléfono');
  for (const texto of [JSON.stringify(eventos), registroDesde(marca)])
    expect(texto).not.toContain('Sintética');
});

it('30 cambios y 60 vistas por minuto y cuenta, sumando PIN, contraseña y redes', async () => {
  const { id } = await h.adentro(alguien().llamar);
  const caja = await marcado((await entrarCon(hotelA)).token);
  const p = await personaConPin();
  const pin = (await abrirConPin(caja.cookie, p)).token;
  const rafaga = (n: number, una: (l: Llamar) => ReturnType<Llamar>) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      enSede(i % 2 ? pin : p.sesion.token),
    );
    return Promise.all(redes.flatMap((l) => Array.from({ length: 5 }, () => una(l))));
  };
  const cambios = await rafaga(40, (l) => pasar(l, randomUUID(), 'x'));
  expect(estados(cambios)).toEqual({ 400: 30, 429: 10 });
  const vistas = await rafaga(70, (l) => ver(l, id));
  expect(estados(vistas)).toEqual({ 200: 60, 429: 10 });
  for (const r of [...cambios, ...vistas].filter((x) => x.estado === 429))
    niega(r, 429, 'solicitud.limite_cuenta');
  // A otra cuenta no le estorba.
  await paso(alguien().llamar, id, h.libre());
});

it('ni un 500 ni nombres de la base en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  expect(registroDesde(marca)).not.toMatch(FUGA_CAMBIO);
});

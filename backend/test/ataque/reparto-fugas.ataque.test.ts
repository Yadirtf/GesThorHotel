import { setTimeout as pausa } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { conHoy } from './apoyo-auditoria';
import { dia, moverVentas, type TipoSembrado } from './apoyo-disponibilidad';
import { dejar, guardado } from './apoyo-estados';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Ficha, limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import { dar, marcarTarea, MIAS, persona, REPARTO, reparto } from './apoyo-reparto';
import { conToken, despedir, type Empleado, enVenta, vendida } from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { alDecir, cambio as aviso, type Cliente, suscrita } from './apoyo-tiempo-real';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Qué se le escapa a quien limpia (#89): nada del huésped ni de su reserva, en respuestas, hechos, actividad o avisos. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let tipo: TipoSembrado;
let huesped: Ficha;
let reservaId: string;
let numero: number;
let ocupada: string;
let rosa: Empleado;
let llaves: Empleado;
let recepcion: Empleado;
let oye: Cliente;

usarIpsDesde(102);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  const leido = await ponerContacto('hotelA');
  recepcion = await persona('recepcion');
  rosa = await persona('camarera');
  llaves = await persona('ama-de-llaves');
  tipo = await enVenta(await como('dueno'), 3);
  huesped = await registrar(recepcion.llamar, leido, {
    nombres: 'Zenobia',
    apellidos: 'Quintanilla',
  });
  const venta = await vendida(recepcion.llamar, tipo.tipoId, { huespedId: huesped.huespedId });
  ({ numero } = venta);
  reservaId = venta.p.reservaId;
  await moverVentas(hotelA.sedeId, -1, 1);
  const [fila] = await consultar<{ id: string }>(
    'SELECT habitacion_id AS id FROM estadias WHERE reserva_id = $1',
    [reservaId],
  );
  ocupada = fila!.id;
  oye = await suscrita(rosa.token, hotelA.sedeId);
});
beforeEach(() => (oye.mensajes.length = 0));
afterAll(async () => {
  oye.socket.close();
  await despedir();
  await restaurarHoteles();
  await limpiarHuespedes();
});

const nadaDe = (texto: string, muestra: string): void => {
  for (const dato of [
    'Zenobia',
    'Quintanilla',
    huesped.huespedId,
    huesped.documento!.numero,
    huesped.telefono!,
    reservaId,
  ])
    expect(texto, muestra).not.toContain(dato);
  expect(texto, muestra).not.toMatch(/huesped|reserva|precio|entrada"|salida"|politica/i);
};

describe('respuestas, hechos y actividad', () => {
  it('con alguien hospedado, solo se sabe si sale o sigue', async () => {
    await dar(llaves.llamar, ocupada, rosa.miembroId);
    expect((await reparto(llaves.llamar))[ocupada]).toMatchObject({ situacion: 'sigue' });
    const mias = await rosa.llamar('GET', MIAS);
    expect(Object.keys(mias.json!).sort()).toEqual(['fecha', 'pisos', 'tareas']);
    const [tarea] = mias.json!.tareas as object[];
    expect(Object.keys(tarea!).sort()).toEqual([
      'cambioId',
      'estado',
      'habitacionId',
      'numero',
      'pisoId',
      'situacion',
      'yaSalio',
    ]);
    const todas = await llaves.llamar('GET', REPARTO);
    for (const [r, m] of [
      [mias, 'mis tareas'],
      [todas, 'reparto'],
    ] as [Respuesta, string][]) {
      nadaDe(r.texto, m);
      expect(r.texto, m).not.toContain(`"numero":${numero}`);
    }
    // Las personas, sin correo, cuenta ni teléfono.
    for (const p of todas.json!.personas as object[])
      expect(Object.keys(p).sort()).toEqual(['camarera', 'miembroId', 'nombre']);
    // Ni las demás habitaciones para quien limpia.
    for (const id of tipo.ids.filter((x) => x !== ocupada)) expect(mias.texto).not.toContain(id);
  });

  it('ni en los hechos guardados, ni en la actividad que ve la dueña, ni en el registro', async () => {
    expect((await marcarTarea(rosa.llamar, ocupada)).estado).toBe(204);
    const hechos = await consultar<{ todo: string }>(
      `SELECT carga::text AS todo FROM plataforma.outbox WHERE empresa_id = $1
          AND tipo IN ('limpieza.habitaciones-asignadas', 'habitaciones.estado-cambiado')`,
      [hotelA.empresaId],
    );
    expect(hechos.length).toBeGreaterThan(1);
    for (const { todo } of hechos) nadaDe(todo, 'hecho');
    const actividad = await (await como('dueno'))('GET', conHoy());
    expect(actividad.estado).toBe(200);
    const deLimpieza = (actividad.json!.movimientos as { tipo: string }[]).filter(
      (m) => m.tipo === 'limpieza.habitaciones-asignadas',
    );
    expect(deLimpieza.length).toBeGreaterThan(0);
    for (const m of deLimpieza)
      nadaDe(JSON.stringify(m).replaceAll(/"huespedId":null|"reservaId":null/g, ''), 'actividad');
    for (const e of [rosa, llaves]) expect((await e.llamar('GET', conHoy())).estado).toBe(403);
    expect(registroDesde(marca)).not.toMatch(/Zenobia|Quintanilla/);
  });
});

describe('en vivo', () => {
  const oido = async (trabajo: () => Promise<unknown>): Promise<unknown[]> => {
    await trabajo();
    await pausa(300);
    return [...oye.mensajes];
  };
  it('una camarera oye «limpieza» y nunca «calendario»: ni en ventas, ni en estados, ni al repartir', async () => {
    const vender = () =>
      vendida(recepcion.llamar, tipo.tipoId, { entrada: dia(20), salida: dia(22) });
    expect(await oido(vender)).toEqual([]);
    const otra = tipo.ids.find((id) => id !== ocupada)!;
    expect(await oido(() => dejar(llaves.llamar, otra, 'limpia'))).toEqual([aviso('limpieza')]);
    oye.mensajes.length = 0;
    expect(await oido(() => dar(llaves.llamar, otra, rosa.miembroId))).toEqual([aviso('limpieza')]);
    expect(await guardado(otra)).toBe('limpia');
    oye.mensajes.length = 0;
    // Lo que se rechaza no avisa.
    const mal = async () =>
      expect((await marcarTarea(rosa.llamar, otra, 'sucia', 'sucia')).estado).toBe(409);
    expect(await oido(mal)).toEqual([]);
  });

  it('no elige tema, ni otra sede, ni otro hotel, ni sigue sin rol', async () => {
    const { token } = rosa;
    const { sedeId } = hotelA;
    for (const extra of [{ temas: ['calendario'] }, { tema: 'calendario' }, { rol: 'dueno' }])
      expect(await alDecir({ token, sedeId, ...extra })).toBe(4400);
    for (const sede of [hotelA.sedeSinRol, hotelB.sedeId])
      expect(await alDecir({ token, sedeId: sede })).toBe(4403);
    const e = await persona('camarera');
    expect(await alDecir({ token: e.token, sedeId })).toBe('lista');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [e.miembroId]);
    expect(await alDecir({ token: e.token, sedeId })).toBe(4403);
  });

  it('lo que se reparte en otra sede no se oye', async () => {
    const playa = conToken(await tokenDe('dueno'), hotelA.sedeSinRol);
    const alli = await persona('camarera', 'hotelA', hotelA.sedeSinRol);
    const t = await enVenta(playa, 1);
    expect(await oido(() => dar(playa, t.ids[0]!, alli.miembroId))).toEqual([]);
  });
});

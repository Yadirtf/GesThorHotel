import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { enDias } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import {
  archivado,
  conPlan,
  gerentes,
  type PlanPedido,
  plan,
  PLANES,
  planesEnBase,
  rutaDe,
  sinFuga,
  sinTocar,
} from './apoyo-planes';
import {
  choque,
  conToken,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  sinVender,
} from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { cuerpoDe, TARIFAS } from './apoyo-tarifas';
import { pedir, usarIpsDesde } from './cliente';

/** Planes de precio (#79): otra empresa, otra sede, sin rol, con PIN y sin sesión. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let admin: Llamar;
let recepcion: Llamar;
let tipoId: string;
let mio: PlanPedido;
let vecino: PlanPedido;
let ajeno: PlanPedido;

usarIpsDesde(35);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  admin = (await gerentes(1))[0]!.llamar;
  recepcion = (await recepcionistas(1))[0]!.llamar;
  ({ tipoId } = await enVenta(admin, 5));
  mio = await conPlan(admin);
  vecino = await conPlan(await como('dueno', 'hotelA', playaId), { nombre: 'De la playa' });
  ajeno = await conPlan(await como('dueno', 'hotelB'), { nombre: 'Del otro hotel' });
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await restaurarHoteles();
});

const AJUSTE = { suplemento: null, descuento: 50 };

describe('ids de otra sede o empresa', () => {
  it('ajustar y archivar: el mismo 404 que uno inventado, y nada cambia', () =>
    sinTocar(async () => {
      const ajustar = await admin('PATCH', rutaDe(randomUUID()), AJUSTE);
      for (const id of [
        ...[vecino.planId, ajeno.planId, ajeno.planId.toUpperCase(), '%00', '__proto__'],
        ...[encodeURIComponent("' OR 1=1--"), `${mio.planId}%20`, `{${mio.planId}}`],
      ])
        for (const [metodo, ruta, cuerpo] of [
          ['PATCH', rutaDe(id), AJUSTE],
          ['PATCH', rutaDe(id), {}],
          ['POST', archivado(id), undefined],
        ] as const) {
          const r = await admin(metodo, ruta, cuerpo);
          sinFuga(r, 404, `${metodo} ${ruta}`);
          expect(cuerpoDe(r)).toEqual(cuerpoDe(ajustar));
        }
    }));

  it('reservar con ellos: la misma respuesta que con uno inventado, sin vender', () =>
    sinVender(async () => {
      const respuestas = [];
      for (const planId of [randomUUID(), vecino.planId, ajeno.planId]) {
        const r = await reservar(recepcion, pedido(tipoId, { planId }));
        choque(r, 'reserva.plan_no_disponible', planId);
        sinFuga(r, 409, planId);
        respuestas.push(cuerpoDe(r));
      }
      expect(new Set(respuestas.map((r) => JSON.stringify(r))).size).toBe(1);
    }));

  it('cotizar y ver las tarifas solo traen los de la sede', async () => {
    for (const [llamar, ruta] of [
      [recepcion, enDias()],
      [admin, TARIFAS],
    ] as const) {
      const r = await llamar('GET', ruta);
      sinFuga(r, 200, ruta);
      expect((r.json!.planes as { planId: string }[]).map((p) => p.planId)).toEqual([mio.planId]);
      expect(r.texto).not.toMatch(/De la playa|Del otro hotel|archivado|sedeId|empresaId/);
    }
  });

  it('crear con el id de otra sede da 409 sin decir qué es; con el de otra empresa, uno propio', async () => {
    const r = await admin('POST', PLANES, plan({ planId: vecino.planId }));
    sinFuga(r, 409, 'id de otra sede');
    expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    expect(r.texto).not.toMatch(/playa/i);
    const mismo = await conPlan(admin, { planId: ajeno.planId, nombre: 'Id repetido' });
    sinFuga(await admin('POST', archivado(mismo.planId)), 204, 'archivar el mío');
    const filas = (await planesEnBase()).filter((p) => p.id === ajeno.planId);
    expect(filas.map((f) => [f.nombre, f.archivado]).sort()).toEqual([
      ['Del otro hotel', false],
      ['Id repetido', true],
    ]);
  });

  it('elegir en la cabecera una sede ajena o sin rol no abre nada', () =>
    sinTocar(async () => {
      const [e] = await gerentes(1);
      for (const sede of [playaId, hotelB.sedeId, randomUUID(), 'x']) {
        const llamar = conToken(e!.token, sede);
        for (const r of [
          await llamar('POST', PLANES, plan()),
          await llamar('PATCH', rutaDe(vecino.planId), AJUSTE),
          await llamar('POST', archivado(ajeno.planId)),
        ]) {
          expect([400, 403, 404], sede).toContain(r.estado);
          sinFuga(r, r.estado, sede);
        }
      }
    }));
});

describe('quién los define', () => {
  const intentos = (id: string) =>
    [
      ['POST', PLANES, plan()],
      ['PATCH', rutaDe(id), AJUSTE],
      ['POST', archivado(id), undefined],
    ] as const;

  it('sin sesión, con el token roto o de otra empresa: 401 o 403', () =>
    sinTocar(async () => {
      const deB = await tokenDe('dueno', 'hotelB');
      const roto = `${deB.slice(0, -4)}AAAA`;
      for (const [metodo, ruta, cuerpo] of intentos(mio.planId)) {
        sinFuga(await pedir(metodo, ruta, { cuerpo }), 401, 'sin sesión');
        sinFuga(await conToken(roto, hotelA.sedeId)(metodo, ruta, cuerpo), 401, 'token roto');
        sinFuga(await conToken(deB, hotelA.sedeId)(metodo, ruta, cuerpo), 403, 'de B');
      }
    }));

  it('recepción, y el PIN aunque sea de quien administra: 403', () =>
    sinTocar(async () => {
      const dueno = await entrarCon(hotelA);
      const caja = await marcado(dueno.token);
      const luis = await personaConPin();
      const conPin = conToken((await abrirConPin(caja.cookie, luis)).token, hotelA.sedeId);
      for (const llamar of [recepcion, conPin])
        for (const [metodo, ruta, cuerpo] of intentos(mio.planId))
          sinFuga(await llamar(metodo, ruta, cuerpo), 403, `${metodo} ${ruta}`);
      sinFuga(await conPin('GET', TARIFAS), 403, 'tarifas con PIN');
      // Lo que sí puede: cotizar y vender con un plan.
      sinFuga(await conPin('GET', enDias()), 200, 'cotizar con PIN');
      // (120.000 − 10 % + 2 × 20.000) × 2 noches.
      const bien = pedido(tipoId, { planId: mio.planId, totalVisto: '296000.00' });
      const r = await reservar(conPin, bien);
      sinFuga(r, 201, 'vender con PIN');
      expect(r.json?.plan).toEqual({ nombre: mio.nombre, noReembolsable: false });
      await consultar("UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1", [
        luis.miembroId,
      ]);
      for (const [metodo, ruta, cuerpo] of intentos(mio.planId)) {
        const r = await conPin(metodo, ruta, cuerpo);
        expect([401, 403], `${metodo} con PIN de administrador`).toContain(r.estado);
        expect(codigo(r)).toBeDefined();
      }
    }));
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cotizar, cuerpo, guardada, limpiar, mover } from './apoyo-cambios';
import { type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import {
  CON_DESCUENTO,
  conConvenio,
  cotizarPara,
  ofrecidos,
  poner,
  puesto,
  rutaDe,
  sinFuga,
  sinTocar,
} from './apoyo-convenios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar, limpio } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import type { PlanPedido } from './apoyo-planes';
import {
  choque,
  conToken,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** El convenio con PIN y sin autorización (#92, ADR-0026 punto 14 y ADR-0015 punto 10): tampoco delata la empresa. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let admin: Llamar;
let ana: Llamar;
let conPin: Llamar;
let luis: Persona;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;
let suyo: PlanPedido;

usarIpsDesde(19968);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  admin = await como('administrador');
  tipo = await enVenta(await como('dueno'), 14);
  ana = (await recepcionistas(1))[0]!.llamar;
  agencia = await conCompania(admin, { razonSocial: 'Viajes Con Clave' });
  // Así lo nombra cualquiera: por la empresa con la que se acordó.
  suyo = await conConvenio(admin, { nombre: 'Tarifa Viajes Con Clave' });
  await puesto(admin, agencia.companiaId, suyo.planId);
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  conPin = conToken((await abrirConPin(caja.cookie, luis)).token, hotelA.sedeId);
});
afterAll(async () => {
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  await despedir();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  await limpiarPines();
});
const con = (cambios = {}) =>
  pedido(tipo.tipoId, {
    ...{ planId: suyo.planId, companiaId: agencia.companiaId, totalVisto: CON_DESCUENTO },
    ...cambios,
  });
const pideClave = (r: Respuesta, que: string) => {
  sinFuga(r, 403, que);
  expect(codigo(r), que).toBe(CON_CLAVE);
  expect(r.texto, que).not.toMatch(/Con Clave/);
};

describe('con PIN', () => {
  it('leer, poner o cotizar por una empresa pide la contraseña, exista o no', () =>
    sinTocar(async () => {
      for (const id of [agencia.companiaId, randomUUID()]) {
        // Quien entra con PIN es de recepción: ni con contraseña podría definir precios.
        sinFuga(await conPin('GET', rutaDe(id)), 403, 'leer');
        sinFuga(await poner(conPin, id, null), 403, 'poner');
        pideClave(await cotizarPara(conPin, id), 'cotizar');
      }
    }));

  it('sin decir la empresa no se ofrece ni se vende, aunque sepa el id del plan', async () => {
    expect(await ofrecidos(conPin)).toEqual([]);
    await sinVender(async () => {
      const inventado = await reservar(conPin, con({ companiaId: null, planId: randomUUID() }));
      choque(inventado, 'reserva.plan_no_disponible');
      const r = await reservar(conPin, con({ companiaId: null }));
      expect(r.json).toEqual(inventado.json);
      pideClave(await reservar(conPin, con()), 'con empresa');
    });
  });

  it('cambiar las fechas de una con convenio funciona sin decir la empresa', async () => {
    const { p } = await vendida(ana, tipo.tipoId, con());
    const { habitacion } = await guardada(p.reservaId);
    const alargar = cuerpo(habitacion, [10, 13], { totalVisto: '324000.00' });
    for (const [que, r] of [
      ['cotizar', await cotizar(conPin, p.reservaId, habitacion, [10, 13])],
      ['mover', await mover(conPin, p.reservaId, alargar)],
    ] as const) {
      sinFuga(r, 200, que);
      expect(r.texto).not.toContain(agencia.companiaId);
    }
    expect((await guardada(p.reservaId)).total).toBe('324000.00');
  });

  it('el nombre del convenio no dice por cuál empresa viene', async () => {
    const { p, numero } = await vendida(ana, tipo.tipoId, con());
    for (const ruta of [
      `${RESERVAS}/${p.reservaId}`,
      `${RESERVAS}/numero/${numero}`,
      RESERVAS,
      `${RESERVAS}/${p.reservaId}/folio`,
      '/api/v1/calendario',
    ]) {
      const r = await conPin('GET', ruta);
      // El calendario sí dice «estadias»: es un campo suyo.
      limpio(r, 200, ruta);
      expect.soft(r.texto, ruta).not.toMatch(/Con Clave/);
    }
  });
});

describe('quien se hospeda retiró su autorización', () => {
  it('con su nombre a la vista, el nombre del convenio no dice por cuál empresa viene', async () => {
    const f = await registrar(ana, await ponerContacto('hotelA'));
    const { p, r } = await vendida(ana, tipo.tipoId, con({ huespedId: f.huespedId }));
    expect(r.json?.compania).toBe('Viajes Con Clave');
    sinFuga(await revocar(ana, f.huespedId), 200, 'retirar');
    const vista = await ana('GET', `${RESERVAS}/${p.reservaId}`);
    sinFuga(vista, 200, 'ver');
    expect(vista.json?.huesped).not.toBeNull();
    expect(vista.json?.compania).toBeNull();
    expect(vista.texto).not.toMatch(/Con Clave/);
  });
});

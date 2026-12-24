import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cotizar, cuerpo, limpiar, mover } from './apoyo-cambios';
import { type CompaniaPedida, conCompania, sinFuga, vaciarCompanias } from './apoyo-companias';
import { buscar as disponibles, dia, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { vendido, ver } from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import { buscar, limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import {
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

/** La empresa de una reserva con PIN (#92, ADR-0026 punto 14): no se pone y ninguna ruta la enseña. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let conPin: Llamar;
let ana: Llamar;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;

usarIpsDesde(18432);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 12);
  ana = (await recepcionistas(1))[0]!.llamar;
  agencia = await conCompania(await como('administrador'), { razonSocial: 'Viajes Con Clave' });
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
const callada = (r: Respuesta, estado: number, que: string) => {
  sinFuga(r, estado, que);
  expect(r.texto, que).not.toMatch(/Con Clave/);
  expect(r.texto, que).not.toContain(agencia.companiaId);
  expect(r.texto, que).not.toContain(String(agencia.nit));
};

describe('ponerla', () => {
  it('buena, inventada o repitiendo una venta: pide la contraseña y no vende', async () => {
    const { companiaId } = agencia;
    const { p } = await vendida(ana, tipo.tipoId, { companiaId });
    await sinVender(async () => {
      for (const cuerpoVenta of [
        pedido(tipo.tipoId, { companiaId }),
        pedido(tipo.tipoId, { companiaId: tipo.tipoId }),
        pedido(tipo.tipoId, { companiaId, totalVisto: '1.00' }),
        p,
      ]) {
        const r = await reservar(conPin, cuerpoVenta);
        callada(r, 403, 'con empresa');
        expect(codigo(r)).toBe(CON_CLAVE);
      }
    });
  });

  it('sin empresa se vende como siempre, también con null', async () => {
    for (const cambios of [{}, { companiaId: null }]) {
      const { r } = await vendida(conPin, tipo.tipoId, cambios);
      expect(r.json?.compania).toBeNull();
    }
  });
});

describe('verla', () => {
  it('ninguna ruta abierta con PIN la dice: lista, número, id, cuenta, cambio, calendario ni cancelación', async () => {
    const leido = await ponerContacto('hotelA');
    const f = await registrar(ana, leido);
    const datos = { companiaId: agencia.companiaId, huespedId: f.huespedId };
    const { p, r, numero } = await vendida(ana, tipo.tipoId, datos);
    expect(r.json?.compania).toBe('Viajes Con Clave');
    const una = `${RESERVAS}/${p.reservaId}`;
    const rutas = [
      RESERVAS,
      `${RESERVAS}/numero/${numero}`,
      una,
      `${una}/folio`,
      `${una}/cancelacion`,
      '/api/v1/calendario',
      `/api/v1/calendario?desde=${dia(9)}&noches=5`,
      disponibles(dia(10), dia(12)),
    ];
    for (const ruta of rutas) {
      const vista = await conPin('GET', ruta);
      callada(vista, 200, ruta);
      // La pantalla con PIN no distingue «ninguna» de «no se muestra».
      if (/"compania"/.test(vista.texto)) expect(vista.texto).toMatch(/"compania":null/);
    }
    expect((await conPin('GET', RESERVAS)).texto).toContain(p.reservaId);
    callada(await buscar(conPin, f.documento!.numero), 200, 'buscar huésped');
    const [actual] = await consultar<{ h: string }>(
      'SELECT habitacion_id AS h FROM estadias WHERE reserva_id = $1',
      [p.reservaId],
    );
    const libre = tipo.ids.at(-1) === actual!.h ? tipo.ids.at(-2)! : tipo.ids.at(-1)!;
    callada(await cotizar(conPin, p.reservaId, libre), 200, 'cotizar cambio');
    callada(await mover(conPin, p.reservaId, cuerpo(libre)), 200, 'mover');
    const cancelar = { motivo: 'huesped', penalidadVista: '0.00' };
    callada(await conPin('POST', `${una}/cancelacion`, cancelar), 200, 'cancelar');
    // Quien entra con contraseña la sigue viendo: moverla y cancelarla no la borraron.
    expect((await ana('GET', una)).json?.compania).toBe('Viajes Con Clave');
  });

  it('un grupo tampoco, y la base no deja ponerla en una de sus reservas', async () => {
    const { p, ids } = await vendido(ana, tipo.tipoId, 2, { companiaId: agencia.companiaId });
    const ponerla = consultar('UPDATE reservas SET compania_id = $2 WHERE id = $1', [
      ids[0],
      agencia.companiaId,
    ]);
    await expect(ponerla).rejects.toMatchObject({ constraint: 'reservas_compania_o_grupo' });
    callada(await ver(conPin, p.grupoId), 200, 'grupo con PIN');
    expect((await ver(ana, p.grupoId)).texto).toContain('Con Clave');
  });

  it('repetir la venta sin empresa no delata que tiene una', async () => {
    // Con PIN se conocen el id (lista), el tipo (disponibilidad) y el precio: el resto del pedido se adivina.
    const { companiaId } = agencia;
    const { p: sin } = await vendida(ana, tipo.tipoId);
    const { p: conEmpresa } = await vendida(ana, tipo.tipoId, { companiaId });
    const [a, b] = [
      await reservar(conPin, sin),
      await reservar(conPin, { ...conEmpresa, companiaId: null }),
    ];
    callada(b, b.estado, 'con una oculta');
    expect([b.estado, codigo(b)], 'no distingue si viene por una empresa').toEqual([
      a.estado,
      codigo(a),
    ]);
  });
});

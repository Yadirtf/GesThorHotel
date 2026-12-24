import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { pedidoBloqueo } from './apoyo-bloqueos';
import { cancelar, cuerpo, limpiar, mover } from './apoyo-cambios';
import { type CompaniaPedida, conCompania, sinFuga, vaciarCompanias } from './apoyo-companias';
import { confirmar, lote } from './apoyo-confirmar';
import type { TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  habitaciones,
  pedidoGrupo,
  sinVender,
  vendido,
  venta,
} from './apoyo-grupos';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { companiaDeReserva } from './apoyo-reserva-compania';
import {
  choque,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Por dónde se escapa o se cuela la empresa de una reserva (#92): grupos, cambios, eventos, actividad y registro. */
const { hotelA } = inject('entorno');
let ana: Llamar;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;
let marca: number;

usarIpsDesde(19200);
beforeAll(async () => {
  marca = registroDesde().length;
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 14);
  ana = (await recepcionistas(1))[0]!.llamar;
  agencia = await conCompania(await como('administrador'), {
    ...{ razonSocial: 'Turismo Delator', correo: 'pagos-secretos@agencia.test' },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
});

describe('por otra puerta', () => {
  it('un grupo no la acepta en ninguna parte: crear, agregar, apartar ni confirmar', async () => {
    const { companiaId } = agencia;
    const { p: grupo } = await vendido(ana, tipo.tipoId);
    const apartadas = await lote(ana, tipo.tipoId, 2);
    const [una, otra] = habitaciones(tipo.tipoId, 2);
    const conElla = [{ ...una, companiaId }, otra];
    await sinVender(async () => {
      for (const [que, r] of [
        ['crear', await crear(ana, pedidoGrupo([una, otra], { companiaId }))],
        ['crear, en null', await crear(ana, pedidoGrupo([una, otra], { companiaId: null }))],
        ['crear, en una', await crear(ana, pedidoGrupo(conElla))],
        ['agregar', await agregar(ana, grupo.grupoId, venta([una], { companiaId }))],
        ['agregar, en una', await agregar(ana, grupo.grupoId, venta([conElla[0]]))],
        ['confirmar', await confirmar(ana, apartadas, 1, { companiaId })],
        [
          'apartar',
          await ana('POST', '/api/v1/bloqueos', pedidoBloqueo(tipo.tipoId, 1, { companiaId })),
        ],
      ] as const)
        sinFuga(r, 400, que);
    });
    sinFuga(await confirmar(ana, apartadas), 201, 'confirmar sin ella');
    const suyas = await consultar(
      'SELECT 1 FROM reservas WHERE empresa_id = $1 AND grupo_id IS NOT NULL AND compania_id IS NOT NULL',
      [hotelA.empresaId],
    );
    expect(suyas).toEqual([]);
  });

  it('repetir una habitación del grupo como reserva suelta con empresa: 409', async () => {
    const { ids } = await vendido(ana, tipo.tipoId);
    const { companiaId } = agencia;
    choque(
      await reservar(ana, pedido(tipo.tipoId, { reservaId: ids[0], companiaId })),
      'reserva.id_en_uso',
    );
    expect(await companiaDeReserva(ids[0]!)).toEqual([null]);
  });

  it('mover o cancelar no la cambian, y mandarla es un 400', async () => {
    const { companiaId } = agencia;
    const { p } = await vendida(ana, tipo.tipoId);
    await sinVender(async () => {
      const una = `${RESERVAS}/${p.reservaId}`;
      const mal = cuerpo(tipo.ids[0]!, [10, 12], { companiaId });
      sinFuga(await mover(ana, p.reservaId, mal), 400, 'mover');
      const motivo = { motivo: 'huesped', penalidadVista: '0.00', companiaId };
      sinFuga(await ana('POST', `${una}/cancelacion`, motivo), 400, 'cancelar');
      for (const metodo of ['PATCH', 'PUT', 'DELETE'])
        sinFuga(await ana(metodo, una, { companiaId }), 404, metodo);
      sinFuga(await ana('PUT', `${una}/compania`, { companiaId, version: 1 }), 404, 'compania');
    });
    expect(await companiaDeReserva(p.reservaId)).toEqual([null]);
  });
});

describe('lo que queda escrito', () => {
  it('las respuestas traen solo su nombre; los eventos, la actividad y el registro, nada', async () => {
    const dueno = await como('dueno');
    const f = await registrar(ana, await ponerContacto('hotelA'));
    const datos = { companiaId: agencia.companiaId, huespedId: f.huespedId };
    const { p, r } = await vendida(ana, tipo.tipoId, datos);
    const una = `${RESERVAS}/${p.reservaId}`;
    const vistas = [r, await ana('GET', una), await ana('GET', RESERVAS)];
    const historial = await ana('GET', `${RESERVAS}/de-huesped/${f.huespedId}`);
    sinFuga(historial, 200, 'historial');
    expect(historial.texto).toContain(p.reservaId);
    expect(historial.texto).not.toMatch(/Delator|compania/i);
    choque(
      await reservar(ana, pedido(tipo.tipoId, { ...datos, companiaId: randomUUID() })),
      'reserva.compania_no_disponible',
    );
    vistas.push(await cancelar(ana, p.reservaId));
    for (const v of vistas) {
      expect(v.texto).toContain('"compania":"Turismo Delator"');
      expect(v.texto).not.toMatch(/pagos-secretos|7654321|plazoDias|companiaId/);
      expect(v.texto).not.toContain(agencia.companiaId);
      expect(v.texto).not.toContain(String(agencia.nit));
      expect(v.cabeceras['cache-control']).toMatch(/no-store/);
    }
    const eventos = await consultar<{ todo: string }>(
      'SELECT to_jsonb(o)::text AS todo FROM plataforma.outbox o WHERE carga::text LIKE $1',
      [`%${p.reservaId}%`],
    );
    expect(eventos.length).toBeGreaterThanOrEqual(2);
    const auditados = (await registroEnBase(hotelA.empresaId, 'reservas.%')).filter((a) =>
      a.todo.includes(p.reservaId),
    );
    expect(auditados).toHaveLength(eventos.length);
    const actividad = movimientosDe(await dueno('GET', conHoy())).filter((m) =>
      JSON.stringify(m).includes(p.reservaId),
    );
    for (const texto of [
      ...[...eventos, ...auditados].map((e) => e.todo),
      JSON.stringify(actividad),
      registroDesde(marca),
    ]) {
      expect(texto).not.toMatch(/Delator|pagos-secretos|7654321/);
      expect(texto).not.toContain(agencia.companiaId);
      expect(texto).not.toContain(String(agencia.nit));
    }
  });
});

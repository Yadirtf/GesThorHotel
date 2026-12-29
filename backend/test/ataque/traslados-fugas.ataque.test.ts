import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { conCompania } from './apoyo-companias';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Ficha, limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada } from './apoyo-llegadas';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  CARTERA,
  conRoles,
  deshacerPase,
  estadoDe,
  hotelListo,
  limpiarTraslados,
  pasada,
  pasar,
  sinFuga,
  traslado,
  verTraslados,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Quién se alojó no queda junto a la empresa que paga (#101): ni en respuestas, eventos, actividad ni registro. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let ana: Llamar;
let f: Ficha;
let empresa: string;
let nit: string;
let reserva: string;
let trasladoId: string;

usarIpsDesde(35584);
beforeAll(async () => {
  await limpiarTraslados();
  await limpiarHuespedes();
  dueno = await como('dueno');
  ana = (await conRoles('recepcion')).llamar;
  f = await registrar(ana, await ponerContacto('hotelA'), { nombres: 'Zunilda Sintética' });
  const c = await conCompania(dueno, {
    ...{ razonSocial: 'Turismo Delator', correo: 'pagos-secretos@agencia.test' },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  [empresa, nit] = [c.companiaId, String(c.nit)];
  const h = await hotelListo(dueno, 1);
  const cambios = { companiaId: empresa, huespedId: f.huespedId };
  reserva = await h.reservada(ana, cambios);
  // Registrada al llegar: desde ahí la cuenta tiene a alguien a quien proteger.
  await alojada(ana, reserva, { huespedId: f.huespedId });
  ({ trasladoId } = await pasada(ana, reserva, empresa));
  sinFuga(await deshacerPase(dueno, reserva, trasladoId), 200, 'deshacer');
  await pasada(ana, reserva, empresa);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
  await limpiarHuespedes();
});

const PERSONA = () =>
  new RegExp(`Zunilda|${f.huespedId}|${f.telefono}|${f.documento!.numero}|huesped`);
const CREDITO = /7654321|pagos-secretos|"?(plazoDias|cupo|deuda)"?:/;

describe('en las respuestas', () => {
  it('recepción ve la empresa y si tiene plazo, no cuánto; nadie ve al huésped junto a ella', async () => {
    const r = await verTraslados(ana, reserva);
    sinFuga(r, 200, 'ver');
    expect(r.texto).toContain('Turismo Delator');
    expect(r.texto).not.toMatch(CREDITO);
    for (const x of [r, await estadoDe(dueno, empresa), await dueno('GET', CARTERA)])
      expect(x.texto).not.toMatch(PERSONA());
  });

  it('los rechazos no dicen cuánto debe, cuánto se le fía ni quién es', async () => {
    const rs = [
      await pasar(ana, reserva, traslado(empresa)),
      await pasar(ana, reserva, traslado(empresa, { saldoVisto: '1.00' })),
      await dueno('POST', `/api/v1/companias/${empresa}/archivar`),
    ];
    for (const r of rs) {
      sinFuga(r, 409, 'rechazo');
      expect(r.texto).not.toMatch(/Delator|240000|7654321|47/);
      expect(r.texto).not.toMatch(PERSONA());
    }
  });
});

describe('en lo escrito', () => {
  it('los eventos llevan la empresa sin el huésped, y ninguno lleva a los dos', async () => {
    const eventos = await consultar<{ tipo: string; todo: string }>(
      `SELECT tipo, to_jsonb(o)::text AS todo FROM plataforma.outbox o WHERE carga::text LIKE $1`,
      [`%${reserva}%`],
    );
    const suyos = eventos.filter((e) => /trasladado|traslado-deshecho/.test(e.tipo));
    expect(suyos.map((e) => e.tipo).sort()).toEqual([
      ...['folios.saldo-trasladado', 'folios.saldo-trasladado', 'folios.traslado-deshecho'],
    ]);
    for (const { tipo, todo } of eventos) {
      expect(todo.includes(empresa) && PERSONA().test(todo), tipo).toBe(false);
      expect(todo, tipo).not.toMatch(/Delator|7654321|pagos-secretos/);
      expect(todo, tipo).not.toContain(nit);
    }
    for (const a of await registroEnBase(hotelA.empresaId, 'folios.%tra%'))
      if (a.todo.includes(empresa)) expect(a.todo).not.toMatch(PERSONA());
  });

  it('la actividad dice cuánto y a cuál empresa, sin quién se alojó; quien no es dueño no la ve', async () => {
    const r = await dueno('GET', conHoy('grupo=cuentas'));
    sinFuga(r, 200, 'actividad');
    const suyos = movimientosDe(r).filter((m) => JSON.stringify(m).includes('Turismo Delator'));
    expect(suyos).toHaveLength(3);
    for (const m of suyos) {
      expect(m.detalle.huespedId).toBeNull();
      expect(JSON.stringify(m)).not.toMatch(new RegExp(`Zunilda|${f.huespedId}|${nit}`));
    }
    for (const llamar of [ana, (await conRoles('contador')).llamar])
      sinFuga(await llamar('GET', conHoy('grupo=cuentas')), 403, 'actividad');
    const vecino = await (await como('dueno', 'hotelB'))('GET', conHoy());
    expect(vecino.texto).not.toMatch(/Turismo Delator/);
  });

  it('el registro de la API no trae nada de esto', () => {
    const escrito = registroDesde(marca);
    for (const dato of ['Zunilda', 'Turismo Delator', nit, '7654321', String(f.documento!.numero)])
      expect(escrito, dato).not.toContain(dato);
    expect(escrito).not.toMatch(/traslados_folio|deuda_de_compania|"estado":500/);
  });
});

it('si el huésped retira su permiso, ya no se ve cuál empresa paga, y aun así se le pasa', async () => {
  const antes = await verTraslados(ana, reserva);
  const suyo = (antes.json!.traslados as { id: string; anulacion: unknown }[]).find(
    (t) => t.id !== trasladoId && t.anulacion === null,
  )!;
  sinFuga(await deshacerPase(dueno, reserva, suyo.id), 200, 'deshacer');
  sinFuga(await revocar(ana, f.huespedId), 200, 'retirar');
  const ultimo = randomUUID();
  const rs = [
    await verTraslados(ana, reserva),
    await verTraslados(dueno, reserva),
    // Adivinarla o equivocarse tampoco la nombra.
    await pasar(ana, reserva, traslado(randomUUID())),
    // La correcta, con un valor falso o el bueno, responde igual: si no, probándolas todas se sabría cuál es.
    await pasar(ana, reserva, traslado(empresa, { saldoVisto: '1.00' })),
    await pasar(ana, reserva, traslado(empresa)),
    await pasar(dueno, reserva, traslado(empresa)),
    await pasar(ana, reserva, traslado(empresa, { companiaId: null, trasladoId: ultimo })),
    await pasar(ana, reserva, traslado(empresa, { trasladoId: ultimo })),
    await pasar(ana, reserva, traslado(randomUUID(), { trasladoId: ultimo })),
    await verTraslados(ana, reserva),
  ];
  expect(rs.map((r) => r.estado)).toEqual([...[200, 200, 409, 409, 409, 409, 200], 409, 409, 200]);
  const codigos = rs.map((r) => r.json?.codigo);
  expect(new Set(codigos.slice(2, 6))).toEqual(new Set(['folio.empresa_distinta']));
  expect(codigos.slice(7, 9)).toEqual(['folio.id_en_uso', 'folio.id_en_uso']);
  for (const r of rs) for (const d of ['Delator', nit, empresa]) expect(r.texto).not.toContain(d);
  expect(rs[0]!.json!.empresa).toMatchObject({ companiaId: null, conCredito: true });
});

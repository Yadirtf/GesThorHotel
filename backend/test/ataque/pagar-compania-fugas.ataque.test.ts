import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { conHoy, movimientosDe, registroEnBase } from './apoyo-auditoria';
import { conCompania } from './apoyo-companias';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Ficha, limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada } from './apoyo-llegadas';
import {
  anularle,
  cajasAbiertas,
  niega,
  pagado,
  pagarle,
  pago,
  queda,
  retuvo,
} from './apoyo-pagar-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { conRoles, hotelListo, limpiarTraslados, pasada } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Lo que paga una empresa no dice de quién era la cuenta (#101): ni respuestas, ni eventos, ni Actividad, ni registro. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let dueno: Llamar;
let f: Ficha;
let empresa: string;
let nit: string;
let reserva: string;
let numero: string;
let pagoId: string;
let rs: Respuesta[];

usarIpsDesde(39168);
beforeAll(async () => {
  await limpiarTraslados();
  await limpiarHuespedes();
  dueno = await como('dueno');
  const ana = (await conRoles('recepcion')).llamar;
  f = await registrar(ana, await ponerContacto('hotelA'), { nombres: 'Zunilda Sintética' });
  const c = await conCompania(dueno, {
    ...{ razonSocial: 'Turismo Pagador', correo: 'pagos-secretos@agencia.test' },
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  [empresa, nit] = [c.companiaId, String(c.nit)];
  const h = await hotelListo(dueno, 1);
  reserva = await h.reservada(ana, { companiaId: empresa, huespedId: f.huespedId });
  await alojada(ana, reserva, { huespedId: f.huespedId });
  await pasada(ana, reserva, empresa);
  const [n] = await consultar<{ n: string }>(
    'SELECT numero::text AS n FROM reservas WHERE id = $1',
    [reserva],
  );
  numero = n!.n;
  const [cobra, anula] = (await administradoras(2)).map((e) => e.llamar) as [Llamar, Llamar];
  await cajasAbiertas(reserva);
  pagoId = await pagado(cobra, empresa, pago({ saldoVisto: '240000.00', medio: 'nequi' }));
  const impuesto = retuvo({ monto: '2000.00', saldoVisto: '239000.00' });
  rs = [
    await pagarle(cobra, empresa, impuesto),
    await anularle(anula, empresa, impuesto.pagoId),
    await anularle(anula, empresa, pagoId),
    await pagarle(cobra, empresa),
    await pagarle(cobra, empresa, pago({ saldoVisto: '240000.00', monto: '240001.00' })),
    await pagarle(cobra, empresa, retuvo({ saldoVisto: '240000.00', monto: '36001.00' })),
    await anularle(anula, empresa, pagoId, { motivo: 'no-recibido' }),
    await pagarle(cobra, empresa, { ...pago(), huespedId: f.huespedId }),
  ];
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
  await limpiarHuespedes();
});

const PERSONA = () =>
  new RegExp(`Zunilda|${f.huespedId}|${f.telefono}|${f.documento!.numero}|${reserva}`);

describe('las respuestas', () => {
  it('solo cuánto falta; los rechazos, ni eso, ni la empresa, ni una regla de la base', () => {
    queda(rs[0]!, 237_000);
    queda(rs[1]!, 239_000);
    queda(rs[2]!, 240_000);
    niega(rs[3]!, 409, 'folio.deuda_cambio');
    niega(rs[4]!, 409, 'folio.pago_mayor_a_la_deuda');
    niega(rs[5]!, 409, 'folio.retencion_excesiva');
    niega(rs[6]!, 409, 'folio.ya_anulado');
    expect(rs[7]!.estado).toBe(400);
    for (const r of rs) {
      expect(r.texto).not.toMatch(PERSONA());
      expect(r.texto).not.toMatch(new RegExp(`Pagador|${nit}|7654321|pagos-secretos`));
      expect(r.cabeceras['cache-control']).toMatch(/no-store/);
    }
  });
});

describe('lo escrito', () => {
  it('cuatro eventos con la empresa y cuánto, sin reserva, huésped, nombre ni NIT', async () => {
    const eventos = await consultar<{ tipo: string; claves: string[]; todo: string }>(
      `SELECT tipo, ARRAY(SELECT jsonb_object_keys(carga) ORDER BY 1) AS claves, to_jsonb(o)::text AS todo
         FROM plataforma.outbox o WHERE carga->>'companiaId' = $1
          AND tipo ~ '^folios[.](pago-de-empresa|retencion)-' ORDER BY ocurrido_en`,
      [empresa],
    );
    expect(eventos.map((e) => e.tipo.replace('folios.', ''))).toEqual([
      ...['pago-de-empresa-registrado', 'retencion-registrada'],
      ...['retencion-anulada', 'pago-de-empresa-anulado'],
    ]);
    for (const { tipo, claves, todo } of eventos) {
      const sobran = claves.filter(
        (c) =>
          !/^(companiaId|pagoId|pago|medio|retencion|saldoEnSede|anulaId|motivoAnulacion)$/.test(c),
      );
      expect(sobran, tipo).toEqual([]);
      expect(todo, tipo).not.toMatch(PERSONA());
      expect(todo, tipo).not.toMatch(new RegExp(`Pagador|${nit}|7654321`));
    }
  });

  it('la Actividad dice la empresa y cuánto; quien no es dueño, o es de otro hotel, no la ve', async () => {
    const r = await dueno('GET', conHoy('grupo=cuentas'));
    const suyos = movimientosDe(r).filter((m) => /pago-de-empresa|retencion-/.test(m.tipo));
    const deElla = suyos.filter((m) => m.detalle.referencia === 'Turismo Pagador');
    expect(deElla).toHaveLength(4);
    for (const m of deElla) {
      const texto = JSON.stringify(m);
      expect(m.detalle.huespedId, m.tipo).toBeNull();
      expect(texto, m.tipo).not.toMatch(PERSONA());
      expect(texto, m.tipo).not.toMatch(new RegExp(`${nit}|"numero":"?${numero}\\b|reserva`, 'i'));
      expect(texto, m.tipo).toMatch(/[12]000/);
    }
    const jefa = (await conRoles('administrador')).llamar;
    expect((await jefa('GET', conHoy('grupo=cuentas'))).estado).toBe(403);
    const vecino = await (await como('dueno', 'hotelB'))('GET', conHoy());
    expect(vecino.texto).not.toMatch(/Turismo Pagador/);
    for (const a of await registroEnBase(hotelA.empresaId, 'folios.%'))
      if (a.todo.includes(pagoId)) expect(a.todo).not.toMatch(PERSONA());
  });

  it('el registro de la API no trae nombres, NIT, valores ni SQL', () => {
    const escrito = registroDesde(marca);
    expect(registroDesde()).not.toBe('');
    for (const dato of ['Zunilda', 'Turismo Pagador', nit, '7654321', String(f.documento!.numero)])
      expect(escrito, dato).not.toContain(dato);
    expect(escrito).not.toMatch(/240000|239000|pagos_compania|deudas_compania|Failed query/);
    expect(escrito).not.toMatch(/"estado":500/);
  });
});

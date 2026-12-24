import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase } from './apoyo-auditoria';
import {
  apartar,
  eventosDe,
  liberar,
  masPara,
  pedidoBloqueo,
  plazo,
  sinTocar,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import {
  confirmado,
  confirmar,
  enBase,
  integros,
  llenarGrupo,
  lote,
  niega,
  pedidoDe,
  pendientes,
  sinFuga,
} from './apoyo-confirmar';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { agregar, habitaciones, porTurnos, vendido, venta, ver } from './apoyo-grupos';
import { estados, registroDesde } from './apoyo-habitaciones';
import { type Leido, limpiarHuespedes, ponerContacto, registrar, revocar } from './apoyo-huespedes';
import { despedir, type Empleado, enVenta, recepcionistas, vendida } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Repetir una confirmación, reusar sus ids, pasar de cien y vender a nombre de quien ya no autoriza (#93, ADR-0027 puntos 6, 8 y 19). */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let leido: Leido;
const quien = porTurnos(() => personal);

usarIpsDesde(14848);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  leido = await ponerContacto('hotelA');
  tipo = await enVenta(await como('dueno'), 40);
  personal = await recepcionistas(10);
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

describe('el mismo envío otra vez', () => {
  it('idéntico: la misma respuesta y las demás siguen apartadas', async () => {
    const l = await lote(quien(), tipo.tipoId, 3);
    const { p, r } = await confirmado(quien(), l);
    expect(pendientes(r)).toBe(2);
    await sinTocar(async () => {
      const otra = await agregar(quien(), l.grupoId, p);
      sinFuga(otra, 201, 'repetido');
      expect(otra.json).toEqual(r.json);
    });
  });

  it('llega tarde, ya confirmado todo o liberado el resto: 201 y no toma nada', async () => {
    const l = await lote(quien(), tipo.tipoId, 2);
    const { p } = await confirmado(quien(), l);
    sinFuga(await liberar(quien(), l.bloqueoId), 200, 'liberar el resto');
    const completo = await lote(quien(), tipo.tipoId);
    const { p: todo } = await confirmado(quien(), completo);
    await sinTocar(async () => {
      sinFuga(await agregar(quien(), l.grupoId, p), 201, 'tarde');
      sinFuga(await agregar(quien(), completo.grupoId, todo), 201, 'cerrado');
    });
  });

  it('apartar de nuevo lo ya confirmado no lo revive, ni prorrogarlo', async () => {
    const p = pedidoBloqueo(tipo.tipoId, 2);
    sinFuga(await apartar(quien(), p), 201, 'apartar');
    const l = { bloqueoId: p.bloqueoId, grupoId: p.grupoId, tipoId: tipo.tipoId };
    await confirmado(quien(), l, 2);
    await sinTocar(async () => {
      const r = await apartar(quien(), p);
      sinFuga(r, 201, 'reintento de apartar');
      expect(pendientes(r)).toBe(0);
      niega(await plazo(quien(), p.bloqueoId, dia(8)), 409, 'bloqueo.ya_liberado');
      sinFuga(await liberar(quien(), p.bloqueoId), 200, 'liberar lo vendido');
    });
    expect((await enBase(p.bloqueoId)).confirmadas).toHaveLength(2);
  });
});

describe('ids de reserva reusados', () => {
  it('de esa confirmación con otros datos o en parte nuevos: 409 sin tomar nada', async () => {
    const l = await lote(quien(), tipo.tipoId, 4);
    const { p } = await confirmado(quien(), l, 2);
    const [una] = p.habitaciones;
    const nueva = habitaciones(tipo.tipoId, 1)[0];
    await sinTocar(async () => {
      for (const cambio of [
        { habitaciones: [una, nueva] },
        { habitaciones: [una], totalVisto: '1.00' },
        { habitaciones: [{ ...(una as object), personas: 1 }], totalVisto: '240000.00' },
        { totalVisto: '1.00' },
      ])
        niega(
          await agregar(quien(), l.grupoId, { ...p, ...cambio }),
          409,
          'reserva.id_en_uso',
          JSON.stringify(cambio),
        );
    });
  });

  it('de una reserva suelta o de otro grupo: 409, sin decir de quién es', async () => {
    const l = await lote(quien(), tipo.tipoId);
    const { p: suelta } = await vendida(quien(), tipo.tipoId);
    const { ids } = await vendido(quien(), tipo.tipoId);
    await sinTocar(async () => {
      for (const reservaId of [suelta.reservaId, ids[0]]) {
        const lista = [{ reservaId, tipoId: tipo.tipoId, personas: 2 }];
        const r = await confirmar(quien(), l, 1, { habitaciones: lista });
        niega(r, 409, 'reserva.id_en_uso');
      }
    });
  });

  it('repetir con el lote un envío que ya salió de lo libre: la del lote sigue apartada y se ve', async () => {
    const l = await lote(quien(), tipo.tipoId);
    const deLoLibre = venta(habitaciones(tipo.tipoId, 1));
    sinFuga(await agregar(quien(), l.grupoId, deLoLibre), 201, 'de lo libre');
    await sinTocar(async () => {
      const r = await agregar(quien(), l.grupoId, { ...deLoLibre, bloqueoId: l.bloqueoId });
      expect([201, 409], r.texto).toContain(r.estado);
      // Responda lo que responda, la habitación sigue apartada y se ve.
      expect(pendientes(await ver(quien(), l.grupoId))).toBe(1);
    });
  });
});

describe('quien responde retiró su autorización', () => {
  it('no se confirma a su nombre; lo ya confirmado se puede reintentar y lo demás, liberar', async () => {
    const f = await registrar(quien(), leido, { nombres: 'Zenobia', apellidos: 'Apartada' });
    const l = await lote(quien(), tipo.tipoId, 3, { responsableId: f.huespedId });
    const { p, r } = await confirmado(quien(), l);
    expect(r.json?.responsable).toBe('Zenobia Apartada');
    sinFuga(await revocar(await como('dueno'), f.huespedId), 200, 'revocar');
    await sinTocar(async () => {
      niega(await confirmar(quien(), l, 2), 409, 'reserva.huesped_no_disponible');
      sinFuga(await agregar(quien(), l.grupoId, p), 201, 'reintento');
    });
    sinFuga(await liberar(quien(), l.bloqueoId), 200, 'liberar');
  });

  it('ni eventos, ni auditoría, ni registro guardan su nombre; el evento dice de qué lote salió', async () => {
    const f = await registrar(quien(), leido, { nombres: 'Zenobia', apellidos: 'Apartada' });
    const l = await lote(quien(), tipo.tipoId, 2, { responsableId: f.huespedId });
    await confirmado(quien(), l, 2, pedidoDe(l, 2));
    const eventos = await eventosDe(l.bloqueoId);
    expect(eventos.map((e) => e.tipo).sort()).toEqual([
      'reservas.habitaciones-apartadas',
      'reservas.reserva-creada',
      'reservas.reserva-creada',
    ]);
    const datos = new RegExp(`Zenobia|${f.documento?.numero}|${f.telefono}`);
    expect(JSON.stringify(eventos)).not.toMatch(datos);
    expect(JSON.stringify(await registroEnBase(hotelA.empresaId, 'reservas.%'))).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});

it('cien por grupo: con 99 en pie se confirma una y no dos, tampoco a la vez', async () => {
  const l = await lote(quien(), tipo.tipoId, 3);
  const { bloqueoId } = masPara(l.grupoId, tipo.tipoId);
  sinFuga(await apartar(quien(), masPara(l.grupoId, tipo.tipoId, 1, { bloqueoId })), 201, 'otro');
  await llenarGrupo(l.grupoId, tipo.tipoId, tipo.ids[0] ?? '', 99);
  await sinTocar(async () => {
    niega(await confirmar(quien(), l, 2), 409, 'grupo.tope_alcanzado');
  });
  const rs = await Promise.all(
    [l, { ...l, bloqueoId }, l, { ...l, bloqueoId }].map((x) => confirmar(quien(), x)),
  );
  expect(estados(rs)).toEqual({ 201: 1, 409: 3 });
});

it('todo lo confirmado quedó completo', integros);

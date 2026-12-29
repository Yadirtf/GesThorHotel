import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { PedidoSinReserva } from '../../../src/modulos/reservas/aplicacion/recibir-sin-reserva';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { ANA, ANDINOS, quien, RETIRADO, uuid } from './reservas-en-memoria';

const [HOY, AYER, MANANA, PASADO] = ['2026-12-22', '2026-12-21', '2026-12-23', '2026-12-24'];

function sedeCon(ahora?: string) {
  const sede = llegadasEnMemoria(ahora);
  const pedido: PedidoSinReserva = {
    ...{ reservaId: uuid(8001), llegadaId: uuid(9001), habitacionId: uuid(101), tipoId: uuid(1) },
    ...{ entrada: HOY, salida: PASADO, personas: 2, huespedId: ANA, planId: null },
    ...{ companiaId: null, totalVisto: '360000.00' },
  };
  const llego = async (cambios: Partial<PedidoSinReserva> = {}, conPin = false) => {
    const r = await sede.recibir.ejecutar(quien, { ...pedido, ...cambios }, conPin);
    return r.ok ? 'ok' : r.error.codigo;
  };
  const nada = () => sede.reservas.length === 0 && sede.eventos.length === 0;
  return { ...sede, pedido, llego, nada };
}

/** Llegar sin reserva (#103): vender y entregar en un paso. */
describe('sin reserva', () => {
  it('queda vendida y con el check-in hecho, y repetirlo devuelve la misma', async () => {
    const sede = sedeCon();
    const r = await sede.recibir.ejecutar(quien, sede.pedido);
    expect(r.ok && r.valor).toMatchObject({
      ...{ numero: 1001, huesped: 'Ana Pérez', cancelable: [] },
      llegada: { llegadaId: uuid(9001), huespedId: ANA, primeraNoche: HOY },
    });
    expect(await sede.llego()).toBe('ok');
    expect(sede.reservas).toHaveLength(1);
    expect(sede.eventos.map((e) => e.tipo)).toEqual([
      'reservas.reserva-creada',
      'reservas.llegada-registrada',
    ]);
  });

  it('un reintento la recibe aunque suba el precio o cambie el día', async () => {
    const sede = sedeCon();
    await sede.llego();
    sede.tarifas.base = [];
    sede.estado.ahora = `${PASADO}T20:00:00Z`;
    expect(await sede.llego()).toBe('ok');
    expect(await sede.llego({ salida: MANANA })).toBe('reserva.id_en_uso');
    expect(await sede.llego({ habitacionId: uuid(102) })).toBe('reserva.id_en_uso');
    expect(await sede.llego({ llegadaId: uuid(9002) })).toBe('reserva.id_en_uso');
  });

  it('si el check-in se deshizo, lo dice en vez de volver a registrarlo', async () => {
    const sede = sedeCon();
    await sede.llego();
    sede.reservas[0] = { ...sede.reservas[0]!, llegada: null };
    expect(await sede.llego()).toBe('llegada.deshecha');
  });

  it('sin autorizar sus datos se aloja igual', async () => {
    const sede = sedeCon();
    expect(await sede.llego({ huespedId: null })).toBe('ok');
    expect(sede.reservas[0]).toMatchObject({ huespedId: null, llegada: { huespedId: null } });
  });

  it('con PIN no se deduce por cuál empresa vino', async () => {
    const sede = sedeCon();
    expect(await sede.llego({ huespedId: null, companiaId: ANDINOS })).toBe('ok');
    expect(await sede.llego({ huespedId: null }, true)).toBe('ok');
    expect(await sede.llego({ huespedId: null })).toBe('reserva.id_en_uso');
  });
});

describe('no queda nada guardado', () => {
  it.each([
    ['cambió el precio', { totalVisto: '1.00' }, 'reserva.precio_cambio'],
    ['no caben', { personas: 3 }, 'estadia.no_caben'],
    ['retiró su permiso', { huespedId: RETIRADO }, 'reserva.huesped_no_disponible'],
    ['es de otro tipo', { habitacionId: uuid(201) }, 'reserva.habitacion_ocupada'],
    ['entra mañana', { entrada: MANANA, totalVisto: '180000.00' }, 'llegada.entrada_no_es_hoy'],
    ['entró ayer', { entrada: AYER, totalVisto: '540000.00' }, 'llegada.entrada_no_es_hoy'],
    ['fechas al revés', { salida: AYER }, 'disponibilidad.fechas_invalidas'],
  ])('si %s', async (_, cambios, esperado) => {
    const sede = sedeCon();
    expect(await sede.llego(cambios)).toBe(esperado);
    expect(sede.nada()).toBe(true);
  });

  it('si la habitación no está lista, está ocupada o la sede no recibe', async () => {
    const sede = sedeCon();
    sede.marcas.set(uuid(101), { estado: 'sucia', marcadaEn: null });
    expect(await sede.llego()).toBe('llegada.habitacion_no_lista');
    expect(sede.nada()).toBe(true);
    sede.estado.sedeActiva = false;
    expect(await sede.llego()).toBe('reserva.sede_inactiva');
    sede.estado.sedeActiva = true;
    sede.vender(102, HOY, MANANA);
    expect(await sede.llego({ habitacionId: uuid(102) })).toBe('reserva.habitacion_ocupada');
    expect(sede.reservas).toHaveLength(1);
  });
});

describe('de madrugada', () => {
  it.each([
    ['4:59', '09:59', 'ok'],
    ['5:00', '10:00', 'llegada.entrada_no_es_hoy'],
  ])('a las %s, la noche de ayer', async (_, utc, esperado) => {
    const sede = sedeCon(`${HOY}T${utc}:00Z`);
    sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date(`${HOY}T09:00:00Z`) });
    expect(await sede.llego({ entrada: AYER, totalVisto: '540000.00' })).toBe(esperado);
  });

  it('donde alguien ya entró con la noche de hoy no se recibe a otro por la de ayer', async () => {
    const sede = sedeCon(`${HOY}T08:00:00Z`);
    sede.adentro.set(uuid(101), MANANA as Fecha);
    const noche = { entrada: AYER, salida: HOY };
    const r = await sede.paraHoy.ejecutar(quien, { ...noche, personas: 1 });
    expect(r.ok && r.valor.map((h) => h.numero)).toEqual(['102', '201', '301']);
    expect(await sede.llego({ ...noche, totalVisto: '180000.00' })).toBe(
      'llegada.habitacion_no_lista',
    );
    expect(sede.nada()).toBe(true);
  });
});

describe('las habitaciones que se pueden entregar', () => {
  it('las libres donde caben, y cuáles están listas', async () => {
    const sede = sedeCon();
    sede.vender(102, HOY, MANANA);
    sede.marcas.set(uuid(201), { estado: 'sucia', marcadaEn: null });
    const buscar = async (cambios = {}) => {
      const pedidas = { entrada: HOY, salida: PASADO, personas: 2, ...cambios };
      const r = await sede.paraHoy.ejecutar(quien, pedidas);
      return r.ok ? r.valor.map((h) => [h.numero, h.lista]) : r.error.codigo;
    };
    expect(await buscar()).toEqual([
      ['101', true],
      ['201', false],
      ['301', false],
    ]);
    expect(await buscar({ personas: 4 })).toEqual([['201', false]]);
    sede.salidas.push({ habitacionId: uuid(101), salida: MANANA });
    sede.adentro.set(uuid(201), HOY as Fecha);
    const r = await sede.paraHoy.ejecutar(quien, { entrada: HOY, salida: PASADO, personas: 2 });
    expect(r.ok && r.valor.map((h) => h.porSalir)).toEqual([false, true, false]);
    expect(await buscar({ entrada: MANANA })).toBe('llegada.entrada_no_es_hoy');
    expect(await buscar({ salida: HOY })).toBe('disponibilidad.fechas_invalidas');
  });
});

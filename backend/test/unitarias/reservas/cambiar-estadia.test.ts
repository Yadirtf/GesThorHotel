import type { Fecha } from '@gesthor/dominio';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  alargar,
  cotizar,
  H102,
  ID,
  mover,
  preparar,
  sede,
  SUITE,
  subirTarifa,
  vender,
} from './apoyo-cambiar';
import { quien, uuid } from './reservas-en-memoria';

beforeEach(preparar);

describe('cambiar de habitación', () => {
  it('conserva el precio aunque la tarifa haya subido, y dice de dónde a dónde', async () => {
    subirTarifa();
    expect(await mover({ habitacionId: H102 })).toBe('2027-01-10 2027-01-12 360000.00');
    expect(sede.ocupaciones[0]?.habitacionId).toBe(H102);
    const evento = JSON.parse(JSON.stringify(sede.eventos[1])) as object;
    expect(evento).toMatchObject({
      tipo: 'reservas.estadia-cambiada',
      carga: { numero: 1001, anterior: { habitacion: '101' }, nueva: { habitacion: '102' } },
    });
    expect(JSON.stringify(evento)).not.toContain('Pérez');
  });

  it('a otro tipo tampoco cambia el precio, y se avisa', async () => {
    expect(await cotizar({ habitacionId: SUITE })).toMatchObject({
      ...{ total: '360000.00', otroTipo: true, agregadas: 0, quitadas: 0 },
      plazo: { fecha: '2027-01-09', hora: '15:00' },
    });
    expect(await mover({ habitacionId: SUITE })).toMatch(/360000\.00$/);
  });

  it('no a una ocupada, inexistente, fuera de servicio hoy o donde no caben', async () => {
    await vender({ reservaId: uuid(2), habitacionId: H102 });
    expect(await mover({ habitacionId: H102 })).toBe('reserva.habitacion_ocupada');
    expect(await cotizar({ habitacionId: H102 })).toBe('reserva.habitacion_ocupada');
    expect(await mover({ habitacionId: uuid(999) })).toBe('reserva.habitacion_no_disponible');
    sede.cerradas.push(SUITE);
    sede.estado.ahora = '2027-01-10T15:00:00Z';
    expect(await mover({ habitacionId: SUITE })).toBe('reserva.habitacion_fuera_de_servicio');
    sede.reservas[0] = { ...sede.reservas[0]!, personas: 5 };
    expect(await mover({ habitacionId: SUITE })).toBe('reserva.no_caben_en_habitacion');
    expect(sede.eventos).toHaveLength(2);
  });

  it('fuera de servicio hoy no impide mover una reserva de otros días', async () => {
    sede.cerradas.push(SUITE);
    expect(await mover({ habitacionId: SUITE })).toMatch(/360000\.00$/);
  });
});

describe('cambiar las fechas', () => {
  it('repetir el pedido dice que sí, sin cambiar ni registrar otra vez', async () => {
    const pedido = { ...alargar, totalVisto: '540000.00' };
    expect(await mover(pedido)).toBe('2027-01-10 2027-01-13 540000.00');
    sede.tarifas.base = [];
    expect(await mover(pedido)).toBe('2027-01-10 2027-01-13 540000.00');
    expect(sede.eventos).toHaveLength(2);
  });

  it('si alguien la cambió entretanto no se pisa, y se dice eso y no otra cosa', async () => {
    await mover({ habitacionId: H102 });
    expect(await mover({ ...alargar, totalVisto: '540000.00' })).toBe('reserva.cambio_entretanto');
    sede.estado.ahora = '2027-01-10T15:00:00Z';
    expect(await mover({ salida: '2027-01-11' })).toBe('reserva.cambio_entretanto');
  });

  it('quitar noches: gratis a tiempo, después no', async () => {
    const acortar = { salida: '2027-01-11', totalVisto: '180000.00' };
    sede.estado.ahora = '2027-01-09T20:01:00Z';
    expect(await mover(acortar)).toBe('reserva.quitar_noches_cuesta');
    sede.estado.ahora = '2027-01-09T19:59:00Z';
    expect(await mover(acortar)).toBe('2027-01-10 2027-01-11 180000.00');
  });

  it('avisa si con esas fechas cancelar ya cuesta: después no se puede volver atrás', async () => {
    sede.estado.ahora = '2027-01-08T15:00:00Z';
    expect(await cotizar(alargar)).toMatchObject({ cancelarCuesta: false });
    expect(await cotizar({ entrada: '2027-01-08' })).toMatchObject({ cancelarCuesta: true });
  });

  it('una entrada nueva no puede haber pasado ni ser muy lejana', async () => {
    const a = (entrada: string, salida: string) => cotizar({ entrada, salida });
    expect(await a('2026-12-21', '2027-01-12')).toBe('disponibilidad.entrada_pasada');
    expect(await a('2029-01-10', '2029-01-12')).toBe('disponibilidad.muy_lejana');
    expect(await a('2027-01-12', '2027-01-12')).toBe('disponibilidad.fechas_invalidas');
    expect(await mover({ salida: 'ayer' })).toBe('disponibilidad.fechas_invalidas');
  });

  it('cumple la estancia mínima si cambia la entrada o se queda menos, no si se alarga', async () => {
    sede.tarifas.temporadas.push({
      ...{ temporadaId: uuid(50), nombre: 'Reyes', estanciaMinima: 4, precios: [] },
      ...{ desde: '2027-01-01' as Fecha, hasta: '2027-01-31' as Fecha },
    });
    expect(await cotizar({ entrada: '2027-01-09' })).toBe('reserva.estancia_minima');
    expect(await cotizar({ salida: '2027-01-11' })).toBe('reserva.estancia_minima');
    expect(await cotizar(alargar)).toMatchObject({ total: '540000.00' });
    expect(await mover({ habitacionId: H102 })).toMatch(/360000\.00$/);
  });
});

describe('quién y cuándo', () => {
  it('con PIN bajar el total pide la contraseña; subirlo o moverla, no', async () => {
    const acortar = { salida: '2027-01-11', totalVisto: '180000.00' };
    expect(await mover(acortar, true)).toBe('requiere-contrasena');
    expect(await mover({ habitacionId: H102 }, true)).toMatch(/360000\.00$/);
    const masNoches = { habitacionId: H102, salida: '2027-01-13', versionVista: 2 };
    expect(await mover({ ...masNoches, totalVisto: '540000.00' }, true)).toMatch(/540000\.00$/);
  });

  it('una que ya terminó: con PIN no se encuentra y con contraseña no se cambia', async () => {
    sede.estado.ahora = '2027-01-13T15:00:00Z';
    const pedido = { salida: '2027-01-14', totalVisto: '720000.00' };
    expect(await mover(pedido, true)).toBe('reserva.no_encontrada');
    expect(await cotizar(pedido, true)).toBe('reserva.no_encontrada');
    expect(await mover(pedido)).toBe('reserva.ya_termino');
    expect(await cotizar(pedido)).toBe('reserva.ya_termino');
  });

  it('cancelada, inexistente o con la sede desactivada', async () => {
    expect(await mover({ reservaId: uuid(9) })).toBe('reserva.no_encontrada');
    sede.estado.sedeActiva = false;
    expect(await mover({ habitacionId: H102 })).toBe('reserva.sede_inactiva');
    await sede.cancelar.ejecutar(quien, {
      ...{ reservaId: ID, motivo: 'huesped', penalidadVista: '0.00' },
    });
    expect(await mover({ habitacionId: H102 })).toBe('reserva.ya_cancelada');
  });
});

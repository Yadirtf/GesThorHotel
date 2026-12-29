import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { PedidoDeHabitacion } from '../../../src/modulos/reservas/aplicacion/cambiar-habitacion';
import { cambioHabitacionEnMemoria } from './cambio-habitacion-en-memoria';
import { quien, uuid } from './reservas-en-memoria';

const [AYER, HOY, MANANA, PASADO] = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];

function sedeCon(entrada = AYER, salida = PASADO) {
  const sede = cambioHabitacionEnMemoria();
  const reservaId = sede.alojado(entrada, salida);
  const cambiar = async (cambios: Partial<PedidoDeHabitacion> = {}, vigentes = false) => {
    const pedido = { reservaId, habitacionId: uuid(102), versionVista: 1, motivo: 'dano' } as const;
    const r = await sede.cambiarHabitacion.ejecutar(quien, { ...pedido, ...cambios }, vigentes);
    return r.ok ? 'ok' : r.error.codigo;
  };
  const ver = (vigentes = false) => sede.prepararCambio.ejecutar(quien, reservaId, vigentes);
  const poner = (cambios: object) => {
    sede.reservas[0] = { ...sede.reservas[0]!, ...cambios };
  };
  const donde = () => sede.ocupaciones[0]!.habitacionId;
  return { ...sede, reservaId, cambiar, ver, poner, donde };
}

/** Cambiar de habitación con el huésped adentro (#103). */
describe('cambiar de habitación', () => {
  it('pasa a la nueva por el mismo precio, deja sucia la anterior y repetirlo no cambia nada', async () => {
    const sede = sedeCon();
    const total = sede.reservas[0]!.total;
    expect(await sede.cambiar()).toBe('ok');
    expect(await sede.cambiar()).toBe('ok');
    expect(sede.donde()).toBe(uuid(102));
    expect(sede.reservas[0]).toMatchObject({ total, entrada: AYER, salida: PASADO });
    expect(sede.marcas.get(uuid(101))?.estado).toBe('sucia');
    expect(sede.retenidas).toEqual([[uuid(101), uuid(102)]]);
    expect(sede.eventos.map((e) => [e.tipo, e.carga])).toEqual([
      [
        'reservas.habitacion-cambiada',
        {
          ...{ reservaId: sede.reservaId, numero: 1001, huespedId: null, motivo: 'dano' },
          anterior: { habitacionId: uuid(101), habitacion: '101' },
          nueva: { habitacionId: uuid(102), habitacion: '102' },
          otroTipo: false,
        },
      ],
      [
        'habitaciones.estado-cambiado',
        { habitacionId: uuid(101), numero: '101', anterior: 'limpia', nuevo: 'sucia' },
      ],
    ]);
  });

  it('a una de otro tipo lo dice; si la dejada ya estaba sucia no lo repite', async () => {
    const sede = sedeCon();
    sede.marcas.set(uuid(101), { estado: 'sucia', marcadaEn: null });
    expect(await sede.cambiar({ habitacionId: uuid(201) })).toBe('ok');
    expect(sede.eventos).toHaveLength(1);
    expect(sede.eventos[0]!.carga).toMatchObject({ otroTipo: true });
  });
});

describe('no se cambia', () => {
  it.each([
    ['sin check-in', { llegada: null }, 'reserva.sin_llegada'],
    ['cancelada', { cancelacion: { motivo: 'hotel', penalidad: null } }, 'reserva.ya_cancelada'],
    ['con check-out', { cierre: { salidaId: uuid(1), registradaEn: null } }, 'reserva.ya_salio'],
    ['si se va hoy', { salida: HOY }, 'reserva.sale_hoy'],
    ['si ya terminó', { salida: AYER, entrada: '2026-12-20' }, 'reserva.ya_termino'],
  ])('%s', async (_, cambios, esperado) => {
    const sede = sedeCon();
    sede.poner(cambios);
    expect(await sede.cambiar()).toBe(esperado);
    const vista = await sede.ver();
    expect(vista.ok || vista.error.codigo).toBe(esperado);
    expect(sede.donde()).toBe(uuid(101));
    expect(sede.eventos).toEqual([]);
  });

  it('con PIN, una cancelada o que ya terminó no se encuentra', async () => {
    const sede = sedeCon();
    sede.poner({ salida: AYER });
    expect(await sede.cambiar({}, true)).toBe('reserva.no_encontrada');
    const vista = await sede.ver(true);
    expect(vista.ok || vista.error.codigo).toBe('reserva.no_encontrada');
    expect(await sede.cambiar({ reservaId: uuid(1) })).toBe('reserva.no_encontrada');
  });

  it('si alguien la cambió entretanto', async () => {
    expect(await sedeCon().cambiar({ versionVista: 2 })).toBe('reserva.cambio_entretanto');
  });

  it('a una inactiva, fuera de servicio, chica, ocupada o que no está lista', async () => {
    const sede = sedeCon();
    sede.inactivas.add(uuid(102));
    expect(await sede.cambiar()).toBe('reserva.habitacion_no_disponible');
    sede.inactivas.clear();
    sede.marcas.set(uuid(102), { estado: 'fuera-de-servicio', marcadaEn: null });
    expect(await sede.cambiar()).toBe('reserva.habitacion_fuera_de_servicio');
    sede.marcas.set(uuid(102), { estado: 'sucia', marcadaEn: null });
    expect(await sede.cambiar()).toBe('llegada.habitacion_no_lista');
    sede.vender(102, MANANA, PASADO);
    expect(await sede.cambiar()).toBe('reserva.habitacion_ocupada');
    sede.poner({ personas: 3 });
    expect(await sede.cambiar()).toBe('reserva.no_caben_en_habitacion');
    expect(sede.donde()).toBe(uuid(101));
  });
});

describe('a cuáles puede pasar', () => {
  it('las libres desde hoy donde caben, sin la suya, y cuáles están listas', async () => {
    const sede = sedeCon();
    sede.vender(102, AYER, HOY);
    sede.adentro.set(uuid(102), HOY as Fecha);
    sede.marcas.set(uuid(201), { estado: 'sucia', marcadaEn: null });
    const vista = await sede.ver();
    if (!vista.ok) throw new Error(vista.error.codigo);
    const { reserva, version, habitacion, libres } = vista.valor;
    expect({ numero: reserva.numero, version, habitacion }).toEqual({
      ...{ numero: 1001, version: 1 },
      habitacion: { habitacionId: uuid(101), numero: '101', tipoId: uuid(1) },
    });
    expect(libres.map((h) => [h.numero, h.lista, h.porSalir])).toEqual([
      ['102', true, true],
      ['201', false, false],
      ['301', false, false],
    ]);
    sede.vender(102, MANANA, PASADO);
    const otra = await sede.ver();
    expect(otra.ok && otra.valor.libres.map((h) => h.numero)).toEqual(['201', '301']);
  });
});

import { describe, expect, it } from 'vitest';
import { gruposEnMemoria, pedidoGrupo } from './grupos-en-memoria';
import { quien, RETIRADO, uuid } from './reservas-en-memoria';

const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const H = (n: number, tipo = 1, personas = 2) => ({
  reservaId: uuid(800 + n),
  tipoId: uuid(tipo),
  personas,
});

function armar() {
  const m = gruposEnMemoria();
  return {
    ...m,
    crear: async (c?: Parameters<typeof pedidoGrupo>[0]) =>
      codigo(await m.vender.crear(quien, pedidoGrupo(c))),
    agregar: async (c?: Parameters<typeof pedidoGrupo>[0]) =>
      codigo(await m.vender.agregar(quien, pedidoGrupo(c))),
  };
}

describe('reservar un grupo (#93)', () => {
  it('vende cada habitación por separado, sin copiar al responsable como huésped', async () => {
    const m = armar();
    expect(await m.crear()).toBe('ok');
    expect(m.reservas.map((r) => [r.numero, r.personas, r.huespedId, r.grupo?.numero])).toEqual([
      [1001, 2, null, 1],
      [1002, 1, null, 1],
    ]);
    expect(new Set(m.ocupaciones.map((o) => o.habitacionId)).size).toBe(2);
    expect(m.eventos.map((e) => e.tipo)).toEqual([
      'reservas.grupo-creado',
      'reservas.reserva-creada',
      'reservas.reserva-creada',
    ]);
    // Ni el nombre del responsable ni el precio por noche van en el registro.
    expect(JSON.stringify(m.eventos)).not.toMatch(/Ana|noches/);
  });

  it('mezcla tipos, cada uno con su precio', async () => {
    const m = armar();
    const habitaciones = [H(1), H(2, 2, 4)];
    expect(await m.crear({ habitaciones, totalVisto: '1160000.00' })).toBe('ok');
    expect(m.reservas.map((r) => r.total.aTexto())).toEqual(['360000.00', '800000.00']);
  });

  it('todo o nada: si no alcanzan dice cuántas quedan y no vende ninguna', async () => {
    const m = armar();
    const habitaciones = [H(1), H(2), H(3)];
    const r = await m.vender.crear(quien, pedidoGrupo({ habitaciones, totalVisto: '1080000.00' }));
    expect(r).toMatchObject({
      ok: false,
      error: {
        codigo: 'grupo.sin_cupo',
        mensaje: 'De Doble solo quedan 2 y pediste 3. No se reservó ninguna',
      },
    });
    expect([m.reservas, m.grupos, m.eventos]).toEqual([[], [], []]);
  });

  it.each([
    [{ totalVisto: '360000.00' }, 'reserva.precio_cambio'],
    [{ responsableId: RETIRADO }, 'reserva.huesped_no_disponible'],
    [{ responsableId: uuid(999) }, 'reserva.huesped_no_disponible'],
    [{ planId: uuid(5) }, 'reserva.plan_no_disponible'],
    [{ habitaciones: [H(1), H(2, 1, 3)] }, 'estadia.no_caben'],
    [{ habitaciones: [H(1), H(2, 9)] }, 'disponibilidad.agotada'],
    [{ habitaciones: [H(1), H(2, 3)] }, 'estadia.sin_precio'],
    [{ entrada: '2026-12-01', salida: '2026-12-03' }, 'disponibilidad.entrada_pasada'],
    [{ salida: '2027-01-10' }, 'disponibilidad.fechas_invalidas'],
    [{ responsableId: null }, 'ok'],
  ])('%o: %s', async (cambios, esperado) => {
    const m = armar();
    expect(await m.crear(cambios)).toBe(esperado);
    if (esperado !== 'ok') expect(m.reservas).toEqual([]);
  });

  it('una sede desactivada no vende', async () => {
    const m = armar();
    m.estado.sedeActiva = false;
    expect(await m.crear()).toBe('reserva.sede_inactiva');
  });

  it('repetir el mismo envío no vende dos veces, aunque el precio haya cambiado', async () => {
    const m = armar();
    await m.crear();
    m.tarifas.base = [];
    expect(await m.crear()).toBe('ok');
    expect(m.reservas).toHaveLength(2);
    expect(m.eventos).toHaveLength(3);
  });

  it('un id repetido con otros datos se rechaza', async () => {
    const m = armar();
    await m.crear();
    expect(await m.crear({ responsableId: null })).toBe('grupo.id_en_uso');
    expect(await m.crear({ habitaciones: [H(1)] })).toBe('grupo.id_en_uso');
    expect(await m.crear({ habitaciones: [H(5), H(6)] })).toBe('grupo.id_en_uso');
    // Una reserva que ya es de otro grupo.
    expect(await m.crear({ grupoId: uuid(701) })).toBe('reserva.id_en_uso');
    expect(m.reservas).toHaveLength(2);
  });
});

describe('agregar habitaciones a un grupo', () => {
  it('suma al precio de hoy, sin tocar las que tenía ni crear otro grupo', async () => {
    const m = armar();
    await m.crear();
    const mas = { habitaciones: [H(3, 2, 4)], totalVisto: '800000.00' };
    expect(await m.agregar(mas)).toBe('ok');
    expect(await m.agregar(mas)).toBe('ok');
    expect(m.reservas.map((r) => r.grupo?.numero)).toEqual([1, 1, 1]);
    expect(m.grupos).toHaveLength(1);
  });

  it('a un grupo que no existe responde que no lo encuentra', async () => {
    expect(await armar().agregar()).toBe('grupo.no_encontrado');
  });

  it('una reserva suelta no se cuela en el grupo por repetir su id', async () => {
    const m = armar();
    const suelta = { ...H(9, 2, 4), entrada: '2027-01-10', salida: '2027-01-12' };
    const datos = {
      ...suelta,
      huespedId: null,
      planId: null,
      companiaId: null,
      habitacionId: null,
    };
    expect(codigo(await m.sueltas.ejecutar(quien, { ...datos, totalVisto: '800000.00' }))).toBe(
      'ok',
    );
    await m.crear();
    const mismo = { habitaciones: [H(9, 2, 4)], totalVisto: '800000.00' };
    expect(await m.agregar(mismo)).toBe('reserva.id_en_uso');
  });

  it('si quien responde retiró su permiso no se le vende más, pero el reintento sigue valiendo', async () => {
    const m = armar();
    await m.crear();
    const mas = { habitaciones: [H(3, 2, 4)], totalVisto: '800000.00' };
    await m.agregar(mas);
    m.grupos[0] = { ...m.grupos[0]!, responsableId: RETIRADO };
    expect(await m.agregar(mas)).toBe('ok');
    const otra = { habitaciones: [H(4, 2, 4)], totalVisto: '800000.00' };
    expect(await m.agregar(otra)).toBe('reserva.huesped_no_disponible');
    expect(m.reservas).toHaveLength(3);
  });

  it('hasta 100 en pie: las canceladas no cuentan', async () => {
    const m = armar();
    await m.crear();
    const [una] = m.reservas;
    const enPie = { ...una!, cancelacion: null };
    m.reservas.push(
      ...Array.from({ length: 98 }, (_, i) => ({ ...enPie, reservaId: uuid(2000 + i) })),
    );
    const mas = { habitaciones: [H(3, 2, 4)], totalVisto: '800000.00' };
    expect(await m.agregar(mas)).toBe('grupo.tope_alcanzado');
    m.reservas[50] = { ...enPie, cancelacion: { motivo: 'huesped', penalidad: una!.total } };
    expect(await m.agregar(mas)).toBe('ok');
  });
});

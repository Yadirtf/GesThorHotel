import { describe, expect, it } from 'vitest';
import type { PedidoDeApartar } from '../../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import { gruposEnMemoria } from './grupos-en-memoria';
import { ANA, quien, RETIRADO, uuid } from './reservas-en-memoria';

const persona = (responsableId: string | null) => ({ responsableId, companiaId: null });

/** Hoy es 2026-12-22. Dos Dobles del 10 al 12 de enero, apartadas hasta el 3. */
const pedido = (cambios: Partial<PedidoDeApartar> = {}): PedidoDeApartar => ({
  bloqueoId: uuid(900),
  grupoId: uuid(700),
  responsable: persona(ANA),
  entrada: '2027-01-10',
  salida: '2027-01-12',
  hasta: '2027-01-03',
  habitaciones: [{ tipoId: uuid(1), cuantas: 2 }],
  ...cambios,
});
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

function armar() {
  const m = gruposEnMemoria();
  return {
    ...m,
    pedir: async (c?: Partial<PedidoDeApartar>) =>
      codigo(await m.apartar.ejecutar(quien, pedido(c))),
    plazo: async (hasta: string, hastaVista = '2027-01-03') =>
      codigo(await m.cambiarApartadas.cambiarPlazo(quien, uuid(900), { hasta, hastaVista })),
    liberar: async (id = uuid(900)) => codigo(await m.cambiarApartadas.liberar(quien, id)),
    ver: () => m.consultar.uno(quien, uuid(700), true),
  };
}

describe('apartar habitaciones para un grupo', () => {
  it('crea el grupo sin reservas, con lo apartado y hasta cuándo', async () => {
    const m = armar();
    expect(await m.pedir()).toBe('ok');
    expect(await m.ver()).toMatchObject({
      valor: {
        ...{ numero: 1, responsable: 'Ana Pérez', reservas: [] },
        apartadas: [{ hasta: '2027-01-03', habitaciones: [{ tipo: 'Doble', cuantas: 2 }] }],
      },
    });
    expect(m.eventos).toMatchObject([
      { tipo: 'reservas.habitaciones-apartadas', carga: { numero: 1, habitaciones: 2 } },
    ]);
    // Sin nombres en el evento.
    expect(JSON.stringify(m.eventos)).not.toContain('Ana');
  });

  it('repetir el envío no aparta más, aunque después se haya liberado; con otros datos se rechaza', async () => {
    const m = armar();
    await m.pedir();
    expect(await m.pedir()).toBe('ok');
    expect(await m.liberar()).toBe('ok');
    expect(await m.pedir()).toBe('ok');
    expect(m.bloqueos).toHaveLength(1);
    expect(await m.pedir({ salida: '2027-01-13' })).toBe('bloqueo.id_en_uso');
    expect(await m.pedir({ habitaciones: [{ tipoId: uuid(1), cuantas: 1 }] })).toBe(
      'bloqueo.id_en_uso',
    );
    expect(await m.pedir({ responsable: persona(null) })).toBe('bloqueo.id_en_uso');
  });

  it('todas o ninguna, y dice cuántas quedan', async () => {
    const m = armar();
    const r = await m.apartar.ejecutar(
      quien,
      pedido({ habitaciones: [{ tipoId: uuid(1), cuantas: 3 }] }),
    );
    expect(r).toMatchObject({
      error: {
        codigo: 'grupo.sin_cupo',
        mensaje: 'De Doble solo quedan 2 y pediste 3. No se apartó ninguna',
      },
    });
    expect([m.bloqueos, m.grupos, m.eventos]).toEqual([[], [], []]);
  });

  it('el plazo va de hoy al día de la llegada', async () => {
    for (const [hasta, respuesta] of [
      ['2026-12-21', 'bloqueo.plazo_invalido'],
      ['2027-01-11', 'bloqueo.plazo_invalido'],
      ['no', 'bloqueo.plazo_invalido'],
      ['2026-12-22', 'ok'],
      ['2027-01-10', 'ok'],
    ] as const) {
      expect(await armar().pedir({ hasta }), hasta).toBe(respuesta);
    }
  });

  it('rechaza lo que tampoco se vendería, y más de 31 noches', async () => {
    expect(await armar().pedir({ salida: '2027-02-11' })).toBe('bloqueo.muy_largo');
    expect(await armar().pedir({ entrada: '2026-12-10', salida: '2026-12-12' })).toBe(
      'disponibilidad.entrada_pasada',
    );
    expect(await armar().pedir({ habitaciones: [{ tipoId: uuid(77), cuantas: 1 }] })).toBe(
      'disponibilidad.agotada',
    );
    expect(await armar().pedir({ responsable: persona(RETIRADO) })).toBe(
      'reserva.huesped_no_disponible',
    );
    const cerrada = armar();
    cerrada.estado.sedeActiva = false;
    expect(await cerrada.pedir()).toBe('reserva.sede_inactiva');
    const conMinimo = armar();
    conMinimo.tarifas.temporadas.push({
      ...{ temporadaId: uuid(5), nombre: 'Alta', precios: [], estanciaMinima: 3 },
      ...{ desde: '2027-01-01', hasta: '2027-01-20' },
    } as never);
    expect(await conMinimo.pedir()).toBe('reserva.estancia_minima');
  });

  it('se aparta para un grupo que ya existe, sin cambiar quién responde', async () => {
    const m = armar();
    const mas = { bloqueoId: uuid(901), entrada: '2027-02-10', salida: '2027-02-12' };
    expect(await m.pedir({ ...mas, responsable: undefined })).toBe('grupo.no_encontrado');
    await m.pedir();
    expect(await m.pedir({ ...mas, responsable: persona(null) })).toBe('grupo.id_en_uso');
    expect(await m.pedir({ ...mas, responsable: undefined })).toBe('ok');
    expect(m.grupos).toHaveLength(1);
  });

  it('no pasa de 20 fechas por grupo ni de 100 por sede', async () => {
    const m = armar();
    await m.pedir();
    const [uno] = m.bloqueos;
    const copias = (n: number, grupoId: string) =>
      Array.from({ length: n }, () => ({ ...uno!, grupoId, habitaciones: [] }));
    m.bloqueos.push(...copias(19, uuid(700)));
    const mas = { bloqueoId: uuid(901), entrada: '2027-02-10', salida: '2027-02-12' };
    expect(await m.pedir({ ...mas, responsable: undefined })).toBe('bloqueo.tope_del_grupo');
    m.bloqueos.push(...copias(80, uuid(701)));
    expect(await m.pedir({ ...mas, grupoId: uuid(702) })).toBe('bloqueo.tope_de_la_sede');
  });
});

describe('prorrogar y liberar', () => {
  it('cambia la fecha si nadie la cambió antes', async () => {
    const m = armar();
    await m.pedir();
    expect(await m.plazo('2027-01-05')).toBe('ok');
    // El mismo cambio otra vez, con la fecha que ya no es: no es un error.
    expect(await m.plazo('2027-01-05')).toBe('ok');
    expect(await m.plazo('2027-01-06')).toBe('bloqueo.cambio_entretanto');
    expect(await m.plazo('2027-01-11', '2027-01-05')).toBe('bloqueo.plazo_invalido');
    expect(m.eventos.at(-1)).toMatchObject({
      tipo: 'reservas.apartadas-prorrogadas',
      carga: { numero: 1, anterior: '2027-01-03', nueva: '2027-01-05' },
    });
    expect(m.eventos).toHaveLength(2);
  });

  it('si quien responde retiró su autorización, se acorta o se libera, pero no se alarga', async () => {
    const m = armar();
    await m.pedir();
    m.grupos[0] = { ...m.grupos[0]!, responsableId: RETIRADO };
    expect(await m.plazo('2027-01-05')).toBe('reserva.huesped_no_disponible');
    expect(await m.plazo('2027-01-02')).toBe('ok');
    expect(await m.liberar()).toBe('ok');
  });

  it('se liberan solas al día siguiente, en hora de Bogotá, y ya no reviven', async () => {
    const m = armar();
    await m.pedir();
    m.estado.ahora = '2027-01-04T04:59:00Z';
    expect((await m.ver()).ok).toBe(true);
    m.estado.ahora = '2027-01-04T05:00:00Z';
    expect(codigo(await m.ver())).toBe('grupo.no_encontrado');
    expect(await m.plazo('2027-01-08')).toBe('bloqueo.ya_liberado');
    // Liberar lo que ya se liberó no es un error ni deja otro hecho.
    expect(await m.liberar()).toBe('ok');
    expect(m.eventos).toHaveLength(1);
    // Y otras personas las pueden apartar.
    const otra = { bloqueoId: uuid(901), grupoId: uuid(701), hasta: '2027-01-08' };
    expect(await m.pedir(otra)).toBe('ok');
  });

  it('liberarlas las devuelve a la venta una sola vez', async () => {
    const m = armar();
    await m.pedir();
    const otra = { bloqueoId: uuid(901), grupoId: uuid(701) };
    expect(await m.pedir(otra)).toBe('grupo.sin_cupo');
    expect([await m.liberar(), await m.liberar()]).toEqual(['ok', 'ok']);
    expect(m.eventos.map((e) => e.tipo)).toEqual([
      'reservas.habitaciones-apartadas',
      'reservas.apartadas-liberadas',
    ]);
    expect(await m.plazo('2027-01-05')).toBe('bloqueo.ya_liberado');
    expect(await m.pedir(otra)).toBe('ok');
    expect(await m.liberar(uuid(999))).toBe('bloqueo.no_encontrado');
    expect(
      codigo(
        await m.cambiarApartadas.cambiarPlazo(quien, uuid(999), {
          ...{ hasta: '2027-01-05', hastaVista: '2027-01-03' },
        }),
      ),
    ).toBe('bloqueo.no_encontrado');
  });
});

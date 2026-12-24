import { describe, expect, it } from 'vitest';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { ANA, quien, RETIRADO, uuid } from './reservas-en-memoria';

const [HOY, AYER, MANANA, PASADO] = ['2026-12-22', '2026-12-21', '2026-12-23', '2026-12-24'];
const ID = uuid(9001);

function sedeCon(entrada = HOY, huespedId: string | null = ANA, ahora?: string) {
  const sede = llegadasEnMemoria(ahora);
  const reservaId = sede.vender(101, entrada, PASADO, huespedId);
  const pedido = { reservaId, llegadaId: ID, huespedId, versionVista: 1, yaEstaba: false };
  const llego = async (cambios: Partial<typeof pedido> = {}, conPin = false) => {
    const r = await sede.registrar.ejecutar(quien, { ...pedido, ...cambios }, conPin);
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { ...sede, reservaId, pedido, llego };
}

/** Registrar el check-in (#98). */
describe('check-in', () => {
  it('queda quién llegó, a cuál y desde qué noche; repetirlo no cambia nada', async () => {
    const sede = sedeCon();
    const r = await sede.registrar.ejecutar(quien, sede.pedido);
    expect(r.ok && r.valor).toMatchObject({
      huesped: 'Ana Pérez',
      llegada: { llegadaId: ID, huespedId: ANA, primeraNoche: HOY },
      cancelable: [],
    });
    expect(await sede.llego({ versionVista: 1 })).toBe('ok');
    expect(sede.eventos).toEqual([
      expect.objectContaining({
        tipo: 'reservas.llegada-registrada',
        carga: expect.objectContaining({
          ...{ habitacion: '101', huespedId: ANA, yaEstaba: false },
        }) as unknown,
      }),
    ]);
  });

  it('otro id, otro huésped o uno ya usado no registran otra vez', async () => {
    const sede = sedeCon();
    await sede.llego();
    expect(await sede.llego({ llegadaId: uuid(9002) })).toBe('llegada.ya_registrada');
    expect(await sede.llego({ huespedId: null })).toBe('llegada.id_en_uso');
    const otra = sede.vender(102, HOY, MANANA);
    expect(await sede.llego({ reservaId: otra })).toBe('llegada.id_en_uso');
  });

  it.each([
    ['mañana', MANANA, 'llegada.aun_no_es_el_dia'],
    ['hoy', HOY, 'ok'],
    ['ayer', AYER, 'ok'],
  ])('con entrada %s', async (_, entrada, esperado) => {
    expect(await sedeCon(entrada).llego()).toBe(esperado);
  });

  it('no si cambió, se canceló o no es de la sede', async () => {
    const sede = sedeCon();
    expect(await sede.llego({ versionVista: 2 })).toBe('reserva.cambio_entretanto');
    expect(await sede.llego({ reservaId: uuid(1) })).toBe('reserva.no_encontrada');
    sede.reservas[0] = { ...sede.reservas[0]!, cancelacion: {} as never };
    expect(await sede.llego()).toBe('reserva.ya_cancelada');
    expect(await sede.llego({}, true)).toBe('reserva.no_encontrada');
  });
});

describe('la habitación', () => {
  it('tiene que estar limpia después de la última salida', async () => {
    const sede = sedeCon();
    const marcadaEn = new Date('2026-12-21T15:00:00Z');
    for (const estado of ['sucia', 'fuera-de-servicio'] as const) {
      sede.marcas.set(uuid(101), { estado, marcadaEn });
      expect(await sede.llego()).toBe('llegada.habitacion_no_lista');
    }
    sede.marcas.set(uuid(101), { estado: 'inspeccionada', marcadaEn });
    sede.salidas.push({ habitacionId: uuid(101), salida: HOY });
    expect(await sede.llego()).toBe('llegada.habitacion_no_lista');
    sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date('2026-12-22T19:00:00Z') });
    sede.inactivas.add(uuid(101));
    expect(await sede.llego()).toBe('llegada.habitacion_no_lista');
    sede.inactivas.clear();
    expect(await sede.llego()).toBe('ok');
  });

  it('no se mira si ya estaba alojado, pero solo desde el día siguiente', async () => {
    const sede = sedeCon(AYER);
    sede.marcas.clear();
    expect(await sede.llego({ yaEstaba: true })).toBe('ok');
    expect(sede.reservas[0]?.llegada?.primeraNoche).toBe(AYER);
    // De madrugada todavía es la noche en que entraba.
    const temprano = sedeCon(AYER, ANA, `${HOY}T07:00:00Z`);
    temprano.marcas.clear();
    expect(await temprano.llego({ yaEstaba: true })).toBe('llegada.habitacion_no_lista');
    const deHoy = sedeCon();
    deHoy.marcas.clear();
    expect(await deHoy.llego({ yaEstaba: true })).toBe('llegada.habitacion_no_lista');
  });
});

describe('el huésped', () => {
  it('quien no dio sus datos se aloja igual y puede darlos después', async () => {
    const sede = sedeCon(HOY, null);
    expect(await sede.llego()).toBe('ok');
    expect(await sede.llego({ huespedId: RETIRADO })).toBe('reserva.huesped_no_disponible');
    expect(await sede.llego({ huespedId: ANA })).toBe('ok');
    expect(await sede.llego({ huespedId: ANA })).toBe('ok');
    expect(await sede.llego({ huespedId: null })).toBe('llegada.id_en_uso');
    expect(sede.eventos.map((e) => e.tipo)).toEqual([
      'reservas.llegada-registrada',
      'reservas.huesped-de-llegada-registrado',
    ]);
  });

  it('quien retiró su permiso solo se aloja en la reserva que ya tenía', async () => {
    expect(await sedeCon(HOY, RETIRADO).llego()).toBe('ok');
    const sede = sedeCon();
    expect(await sede.llego({ huespedId: RETIRADO })).toBe('reserva.huesped_no_disponible');
    expect(await sede.llego({ huespedId: uuid(1) })).toBe('reserva.huesped_no_disponible');
  });

  it('se muestra quien llegó, no quien reservó', async () => {
    const sede = sedeCon();
    const r = await sede.registrar.ejecutar(quien, { ...sede.pedido, huespedId: null });
    expect(r.ok && r.valor.huesped).toBeNull();
  });
});

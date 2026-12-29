import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  contextoDe,
  type Solicitante,
} from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { errorSede } from '../../src/modulos/empresas/dominio/sede';
import { RepositorioSedesPg } from '../../src/modulos/empresas/infraestructura/repositorio-sedes-pg';
import type { RolEfectivo } from '../../src/compartido/dominio/permisos';
import { codigo, hotelNuevo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, deshacer } from './apoyo-llegadas';
import { ejecutor, hotel } from './apoyo-reservas';
import {
  alojada,
  cartera,
  companias,
  devolver,
  dos,
  fiada,
  idNuevo,
  pasar,
  uno,
} from './apoyo-traslados';

const contar = async (reservaId: string) =>
  (
    await filas<{ n: number }>(
      'SELECT count(*)::int AS n FROM traslados_folio WHERE reserva_id = $1',
      [reservaId],
    )
  )[0]?.n;
/** Con un rol en cada sede, como quien inició sesión. */
const conRoles = (centro: RolEfectivo, playa: RolEfectivo): Solicitante => {
  const { sedeActivaId } = hotel.centro.acceso;
  const otra = hotel.playa.acceso.sedeActivaId;
  const sedes = [
    { sedeId: sedeActivaId, rol: centro },
    { sedeId: otra, rol: playa },
  ];
  return { ...hotel.centro, acceso: { ...hotel.centro.acceso, sedes } } as unknown as Solicitante;
};

describe('pasar una cuenta a una empresa, en PostgreSQL (#101)', () => {
  it('queda en cero, deja un hecho y se puede deshacer una sola vez', async () => {
    const [{ id }, empresa, trasladoId] = [await alojada(), await fiada(), idNuevo()];
    expect(await pasar(id, empresa, { trasladoId })).toBe('0.00');
    expect(await pasar(id, empresa, { trasladoId })).toBe('0.00');
    const r = await Promise.all([devolver(id, trasladoId), devolver(id, trasladoId, dos)]);
    expect(r).toEqual(['240000.00', '240000.00']);
    expect(await contar(id)).toBe(2);
    const hechos = await filas<{ tipo: string; carga: string }>(
      `SELECT tipo, carga::text FROM plataforma.outbox
        WHERE carga->>'reservaId' = $1 AND tipo LIKE 'folios.%' ORDER BY registrado_en`,
      [id],
    );
    expect(hechos.map((h) => h.tipo)).toEqual([
      'folios.saldo-trasladado',
      'folios.traslado-deshecho',
    ]);
    expect(hechos.map((h) => h.carga).join()).not.toContain('huesped');
  });

  it('dos personas a la vez: una sola la pasa', async () => {
    const [{ id }, empresa] = [await alojada(), await fiada()];
    const r = await Promise.all([pasar(id, empresa), pasar(id, empresa, { desde: dos })]);
    expect(r.sort()).toEqual(['0.00', 'folio.nada_por_pasar']);
    expect(await contar(id)).toBe(1);
  });

  it('el tope vale para todo el hotel, aunque dos sedes la pasen a la vez', async () => {
    const [centro, playa] = [await alojada(), await alojada(hotel.playa)];
    const empresa = await fiada(300_000);
    const r = await Promise.all([
      pasar(centro.id, empresa),
      pasar(playa.id, empresa, { desde: dos, en: hotel.playa }),
    ]);
    expect(r.sort()).toEqual(['0.00', 'folio.cupo_excedido']);
  });

  it('sin check-in espera, y con la cuenta pasada el check-in no se deshace', async () => {
    const [sinLlegar, empresa] = [await alojable(), await fiada()];
    expect(await pasar(sinLlegar.id, empresa)).toBe('folio.aun_puede_cambiar');
    const { id, llegadaId } = await alojada();
    const trasladoId = idNuevo();
    await pasar(id, empresa, { trasladoId });
    expect(codigo(await deshacer(id, llegadaId))).toBe('llegada.saldo_trasladado');
    await devolver(id, trasladoId);
    expect(codigo(await deshacer(id, llegadaId))).toBe('ok');
  });

  it('a la que debe no se la archiva, ni si se la pasan en ese momento', async () => {
    const [{ id }, empresa, trasladoId] = [await alojada(), await fiada(), idNuevo()];
    const archivar = async () => codigo(await companias.archivar(hotel.centro, empresa, true));
    const [paso, archivo] = await Promise.all([pasar(id, empresa, { trasladoId }), archivar()]);
    expect([
      ['0.00', 'compania.con_saldo'],
      ['folio.empresa_archivada', 'ok'],
    ]).toContainEqual([paso, archivo]);
    if (paso !== '0.00') return;
    expect(await archivar()).toBe('compania.con_saldo');
    await devolver(id, trasladoId);
    expect(await archivar()).toBe('ok');
  });

  it('la empresa o la reserva de otro hotel no existen', async () => {
    const [{ id }, empresa, ajeno] = [await alojada(), await fiada(), await hotelNuevo()];
    expect(await pasar(id, randomUUID())).toBe('folio.empresa_no_encontrada');
    expect(await pasar(id, empresa, { en: ajeno.centro })).toBe('folio.reserva_no_encontrada');
    expect(await pasar(id, empresa, { en: hotel.playa })).toBe('folio.reserva_no_encontrada');
    const suDueno = { ...conRoles('dueno', 'dueno'), empresaId: ajeno.empresaId };
    expect(await cartera.estadoDeCuenta(suDueno, empresa, null)).toBeNull();
  });
});

describe('la sede donde deben (#101)', () => {
  it('no se desactiva mientras le deban, ni desde otra sede', async () => {
    const sedes = new RepositorioSedesPg(ejecutor);
    const apagar = async () =>
      codigo(
        await sedes.cambiar(contextoDe(hotel.centro), async (c) => {
          await c.cambiarEstado(hotel.playa.acceso.sedeActivaId, 'inactiva');
          return { ok: false as const, error: errorSede('sede.no_encontrada') };
        }),
      );
    const { id } = await alojada(hotel.playa);
    await pasar(id, await fiada(), { en: hotel.playa });
    const vivas = await filas<{ saldo: string }>(
      'SELECT sum(monto)::text AS saldo FROM traslados_folio WHERE sede_id = $1',
      [hotel.playa.acceso.sedeActivaId],
    );
    expect(Number(vivas[0]?.saldo)).toBeGreaterThan(0);
    expect(await apagar()).toBe('sede.con_cuentas_por_cobrar');
  });
});

describe('lo que deben las empresas', () => {
  it('cada quien ve las sedes donde cobra; de las demás, solo cuánto', async () => {
    const [centro, playa] = [await alojada(), await alojada(hotel.playa)];
    const empresa = await fiada();
    const deshecho = idNuevo();
    await pasar(centro.id, empresa, { trasladoId: deshecho });
    await devolver(centro.id, deshecho);
    await pasar(centro.id, empresa, { desde: uno });
    await pasar(playa.id, empresa, { en: hotel.playa });

    const estado = async (en: Solicitante) => {
      const e = await cartera.estadoDeCuenta(en, empresa, null);
      return [
        e?.saldo.aTexto(),
        e?.enOtrasSedes.aTexto(),
        e?.renglones.map((r) => r.deshecho !== null),
      ];
    };
    expect(await estado(conRoles('dueno', 'dueno'))).toEqual([
      '480000.00',
      '0.00',
      [false, false, true],
    ]);
    expect(await estado(conRoles('contador', 'camarera'))).toEqual([
      '240000.00',
      '240000.00',
      [false, true],
    ]);
    const suya = async (en: Solicitante) =>
      (await cartera.empresas(en)).empresas.find((e) => e.companiaId === empresa)?.saldo.aTexto();
    expect(await suya(conRoles('dueno', 'dueno'))).toBe('480000.00');
    expect(await suya(conRoles('contador', 'camarera'))).toBe('240000.00');
    expect(await suya(conRoles('camarera', 'camarera'))).toBeUndefined();
  });

  it('se lee por páginas sin repetir ni saltar', async () => {
    const [{ id }, empresa] = [await alojada(), await fiada()];
    await filas(
      `INSERT INTO traslados_folio (empresa_id, sede_id, id, reserva_id, cuenta, compania_id, monto,
         plazo_dias, registrado_en, registrado_por)
       SELECT $1, $2, gen_random_uuid(), $3, 1, $4, 1000, 30, now() - (n / 2) * interval '1 second', $1
         FROM generate_series(1, 120) n`,
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId, id, empresa],
    );
    const vistos: string[] = [];
    let siguiente: Parameters<typeof cartera.estadoDeCuenta>[2] = null;
    do {
      const e = await cartera.estadoDeCuenta(conRoles('dueno', 'dueno'), empresa, siguiente);
      vistos.push(...(e?.renglones ?? []).map((r) => r.id));
      siguiente = e?.siguiente ?? null;
    } while (siguiente);
    expect([vistos.length, new Set(vistos).size]).toEqual([120, 120]);
  });
});

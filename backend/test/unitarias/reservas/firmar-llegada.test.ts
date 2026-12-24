import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { Permiso } from '../../../src/compartido/dominio/permisos';
import type { Firma } from '../../../src/modulos/reservas/dominio/firma';
import { firmasEnMemoria, TRAZO } from './firmas-en-memoria';
import { ANA, quien, uuid } from './reservas-en-memoria';

const con = (...permisos: Permiso[]): Solicitante => ({
  ...quien,
  acceso: { ...quien.acceso, permisos },
});
const recepcion = con('reservas.gestionar');
const supervisa = con('reservas.gestionar', 'reservas.deshacer_llegada');
const ID = uuid(9001);

async function alojado(huespedId: string | null = ANA) {
  const sede = firmasEnMemoria();
  const reservaId = sede.vender(101, '2026-12-22', '2026-12-24', huespedId);
  const llegada = { reservaId, huespedId, llegadaId: ID, versionVista: 1, yaEstaba: false };
  expect((await sede.registrar.ejecutar(quien, llegada)).ok).toBe(true);
  const { firmas } = sede;
  const hoja = async (soloVigentes = false) => {
    const r = await firmas.consultar.ejecutar(recepcion, reservaId, soloVigentes);
    return r.ok ? r.valor : r.error.codigo;
  };
  const huella = async () => {
    const h = await hoja();
    return typeof h === 'string' ? h : (h.porFirmar?.huella ?? 'nada');
  };
  const firmar = async (vista: string, firma: Firma = TRAZO, soloVigentes = false) => {
    const pedido = { reservaId, llegadaId: ID, huella: vista, firma };
    const r = await firmas.firmar.ejecutar(recepcion, pedido, soloVigentes);
    return r.ok ? 'ok' : r.error.codigo;
  };
  const ver = async (como = recepcion, llegadaId = ID) => {
    const r = await firmas.ver.ejecutar(como, { reservaId, llegadaId });
    return r.ok ? r.valor : r.error.codigo;
  };
  const cambiar = (cambios: object) => {
    sede.reservas[0] = { ...sede.reservas[0]!, ...cambios };
  };
  return { ...sede, reservaId, hoja, huella, firmar, ver, cambiar };
}
const permiso = (cambios: object) => ({
  ...{ nombre: 'Ana Pérez', autoriza: true, cubreFirma: true, numeroAutorizacion: 2 },
  ...cambios,
});

describe('firmar la hoja de llegada', () => {
  it('se firma lo que se mostró, y se ve tal cual aunque después cambie todo', async () => {
    const sede = await alojado();
    expect(await sede.hoja()).toMatchObject({
      porFirmar: { hoja: { sede: 'Centro', huesped: 'Ana Pérez', habitacion: '101' } },
      ...{ impide: null, firmada: null },
    });
    expect(await sede.firmar(await sede.huella())).toBe('ok');
    expect(sede.eventos.at(-1)).toMatchObject({ tipo: 'reservas.hoja-firmada' });
    expect(await sede.hoja()).toMatchObject({ porFirmar: null, firmada: { seVe: true } });
    sede.quienes.set(ANA, permiso({ nombre: 'Anita' }));
    sede.cambiar({ salida: '2026-12-26' });
    expect(await sede.ver()).toMatchObject({
      hoja: { huesped: 'Ana Pérez', llegada: '2026-12-22', salida: '2026-12-24' },
      firma: TRAZO,
    });
    expect(sede.eventos.at(-1)?.tipo).toBe('reservas.firma-vista');
    // Nada de lo firmado sale en la actividad.
    expect(JSON.stringify(sede.eventos)).not.toMatch(/Pérez|trazo|huella/);
  });

  it('repetirla no la duplica, tampoco si entretanto cambió la reserva; otra no la reemplaza', async () => {
    const sede = await alojado();
    const huella = await sede.huella();
    expect(await sede.firmar(huella)).toBe('ok');
    sede.cambiar({ salida: '2026-12-26' });
    sede.quienes.set(ANA, permiso({ autoriza: false, cubreFirma: false }));
    expect(await sede.firmar(huella)).toBe('ok');
    expect(await sede.firmar(huella, { tipo: 'nombre', nombre: 'Ana' })).toBe(
      'firma.ya_registrada',
    );
    expect(await sede.firmar('0'.repeat(64))).toBe('firma.ya_registrada');
    expect(sede.eventos.filter((e) => e.tipo === 'reservas.hoja-firmada')).toHaveLength(1);
  });

  it('si algo cambió desde que se mostró no se guarda', async () => {
    const sede = await alojado();
    const huella = await sede.huella();
    sede.cambiar({ salida: '2026-12-25' });
    expect(await sede.firmar(huella)).toBe('firma.hoja_cambio');
    sede.quienes.set(ANA, permiso({ nombre: 'Ana María' }));
    expect(await sede.firmar(huella)).toBe('firma.hoja_cambio');
    expect(sede.guardadas.size).toBe(0);
  });

  it('una firma que no se ve no se guarda', async () => {
    const sede = await alojado();
    const vacia = { tipo: 'trazo', trazos: [[1, 1]] } as const;
    expect(await sede.firmar(await sede.huella(), vacia)).toBe('firma.trazo_vacio');
  });
});

describe('cuándo no se firma en pantalla', () => {
  it('sin huésped, sin su permiso o con uno que no nombra la firma', async () => {
    const sinDatos = await alojado(null);
    expect(await sinDatos.hoja()).toMatchObject({ porFirmar: null, impide: 'firma.falta_huesped' });
    expect(await sinDatos.firmar('0'.repeat(64))).toBe('firma.falta_huesped');
    const sede = await alojado();
    const huella = await sede.huella();
    sede.quienes.set(ANA, permiso({ cubreFirma: false }));
    expect(await sede.hoja()).toMatchObject({ impide: 'firma.texto_no_la_cubre' });
    expect(await sede.firmar(huella)).toBe('firma.texto_no_la_cubre');
    sede.quienes.set(ANA, permiso({ autoriza: false, cubreFirma: false }));
    expect(await sede.hoja()).toMatchObject({ impide: 'firma.sin_autorizacion' });
    expect(await sede.firmar(huella)).toBe('firma.sin_autorizacion');
  });

  it('el día después de la salida; con PIN, como si no existiera', async () => {
    const sede = await alojado();
    const huella = await sede.huella();
    sede.estado.ahora = '2026-12-25T15:00:00Z';
    expect(await sede.hoja()).toMatchObject({ impide: 'reserva.ya_termino' });
    expect(await sede.firmar(huella)).toBe('reserva.ya_termino');
    expect(await sede.hoja(true)).toBe('reserva.no_encontrada');
    expect(await sede.firmar(huella, TRAZO, true)).toBe('reserva.no_encontrada');
  });

  it('antes de llegar, o sin la llave de cifrado', async () => {
    const sede = firmasEnMemoria();
    const reservaId = sede.vender(101, '2026-12-22', '2026-12-24', ANA);
    const r = await sede.firmas.consultar.ejecutar(recepcion, reservaId, false);
    expect(!r.ok && r.error.codigo).toBe('llegada.no_registrada');
    const otra = await alojado();
    const { sinLlave } = otra;
    const hoja = await sinLlave.consultar.ejecutar(recepcion, otra.reservaId, false);
    expect(hoja).toMatchObject({ valor: { porFirmar: null, impide: 'firma.no_disponible' } });
    const pedido = { reservaId: otra.reservaId, llegadaId: ID, huella: '', firma: TRAZO };
    const f = await sinLlave.firmar.ejecutar(recepcion, pedido, false);
    expect(!f.ok && f.error.codigo).toBe('firma.no_disponible');
    expect(await otra.firmar(await otra.huella())).toBe('ok');
    const v = await sinLlave.ver.ejecutar(recepcion, { ...otra, llegadaId: ID });
    expect(!v.ok && v.error.codigo).toBe('firma.no_disponible');
  });
});

describe('ver una firma', () => {
  it('no, si retiró su permiso o no hay ninguna', async () => {
    const sede = await alojado();
    expect(await sede.ver()).toBe('firma.no_encontrada');
    await sede.firmar(await sede.huella());
    sede.quienes.set(ANA, permiso({ autoriza: false, cubreFirma: false }));
    expect(await sede.hoja()).toMatchObject({ firmada: { seVe: false } });
    const antes = sede.eventos.length;
    expect(await sede.ver()).toBe('firma.sin_autorizacion');
    // Volver a autorizar con un texto que no la nombra no la devuelve.
    sede.quienes.set(ANA, permiso({ cubreFirma: false }));
    expect(await sede.hoja()).toMatchObject({ firmada: { seVe: false } });
    expect(await sede.ver()).toBe('firma.texto_no_la_cubre');
    expect(sede.eventos).toHaveLength(antes);
  });

  it('la de una llegada deshecha solo la ve quien supervisa', async () => {
    const sede = await alojado();
    await sede.firmar(await sede.huella());
    const { reservaId } = sede;
    const motivo = 'reserva-equivocada' as const;
    await sede.deshacer.ejecutar(recepcion, { reservaId, llegadaId: ID, motivo });
    expect(await sede.ver()).toBe('firma.no_encontrada');
    expect(await sede.ver(supervisa)).toMatchObject({ firma: TRAZO });
    expect(await sede.firmar('0'.repeat(64))).toBe('llegada.no_registrada');
  });
});

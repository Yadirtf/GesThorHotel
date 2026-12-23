import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase } from './apoyo-auditoria';
import { dia, sinFuga } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import {
  choque,
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';
import { correrEstadias } from '../integracion/rls/sembrar-estadia';

/** Cancelar con PIN en un equipo compartido (#95, ADR-0017 punto 14) y los topes por cuenta. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let caja: Marcado;
let vendedora: Llamar;
let tipoId: string;
let enPlaya: Empleado;

usarIpsDesde(60);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  ({ tipoId } = await enVenta(await como('dueno'), 12));
  caja = await marcado((await entrarCon(hotelA)).token);
  vendedora = (await recepcionistas(1))[0]!.llamar;
  enPlaya = (await recepcionistas(1, 'hotelA', playaId))[0]!;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiar();
});

const costo = (llamar: Llamar, id: string) => llamar('GET', `${RESERVAS}/${id}/cancelacion`);
const cancelar = (llamar: Llamar, id: string, motivo = 'huesped') =>
  llamar('POST', `${RESERVAS}/${id}/cancelacion`, { motivo, penalidadVista: '0.00' });
const porNumero = (llamar: Llamar, n: number) => llamar('GET', `${RESERVAS}/numero/${n}`);
/** Una persona nueva: su sesión de PIN y la de contraseña, con sus propios topes. */
async function persona(): Promise<Persona & { conPin: Llamar; tokenPin: string; token: string }> {
  const p = await personaConPin();
  const { token: tokenPin } = await abrirConPin(caja.cookie, p);
  return { ...p, tokenPin, token: p.sesion.token, conPin: conToken(tokenPin, hotelA.sedeId) };
}
const correr = (reservaId: string, desde: number, hasta: number) =>
  consultar(correrEstadias('reserva_id'), [reservaId, dia(desde), dia(hasta)]);
const enPie = async (id: string) =>
  (await consultar('SELECT 1 FROM cancelaciones WHERE reserva_id = $1', [id])).length === 0;

describe('con PIN', () => {
  it('por el hotel pide la contraseña, en pie, cancelada o inventada, y nada cambia', async () => {
    const { conPin } = await persona();
    const { p } = await vendida(vendedora, tipoId);
    for (const id of [p.reservaId, p.reservaId.toUpperCase(), 'x']) {
      const r = await cancelar(conPin, id, 'hotel');
      sinFuga(r, 403, id);
      expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
    }
    expect(await enPie(p.reservaId)).toBe(true);
    sinFuga(await cancelar(conPin, p.reservaId), 200, 'por el huésped');
    sinFuga(await cancelar(conPin, p.reservaId, 'hotel'), 403, 'ya cancelada');
  });

  it('«No llegó» pide la contraseña: cambiaría el hospedaje por un cobro menor (#86)', async () => {
    const { conPin } = await persona();
    const { p } = await vendida(vendedora, tipoId);
    await correr(p.reservaId, -1, 1);
    const r = await cancelar(conPin, p.reservaId, 'no-show');
    sinFuga(r, 403, 'no-show');
    expect(r.json?.codigo).toBe('cuenta.requiere_contrasena');
    expect(await enPie(p.reservaId)).toBe(true);
    sinFuga(await cancelar(vendedora, p.reservaId, 'no-show'), 200, 'con contraseña');
  });

  it('cancelar queda a su nombre', async () => {
    const { conPin, cuentaId } = await persona();
    const { p } = await vendida(vendedora, tipoId);
    sinFuga(await cancelar(conPin, p.reservaId), 200, 'cancelar');
    const hechos = await registroEnBase(hotelA.empresaId, 'reservas.reserva-cancelada');
    const mio = hechos.filter((h) => h.todo.includes(p.reservaId));
    expect(mio).toHaveLength(1);
    expect(mio[0]!.todo).toContain(cuentaId);
  });

  it('por número no distingue una cancelada, una terminada y una que no existe', async () => {
    const { conPin, token } = await persona();
    const conClave = conToken(token, hotelA.sedeId);
    const cancelada = await vendida(vendedora, tipoId);
    sinFuga(await cancelar(vendedora, cancelada.p.reservaId), 200, 'cancelar');
    const terminada = await vendida(vendedora, tipoId);
    await correr(terminada.p.reservaId, -3, -1);
    const nada = await porNumero(conPin, 888_888);
    sinFuga(nada, 404, 'inventada');
    for (const { numero } of [cancelada, terminada]) {
      const r = await porNumero(conPin, numero);
      sinFuga(r, 404, String(numero));
      expect(r.json).toEqual(nada.json);
      sinFuga(await porNumero(conClave, numero), 200, 'con contraseña');
    }
    await correr(terminada.p.reservaId, -2, 0);
    sinFuga(await porNumero(conPin, terminada.numero), 200, 'sale hoy');
  });

  it('una cancelada que ya terminó no se abre repitiendo su cancelación', async () => {
    const { conPin } = await persona();
    const { p } = await vendida(vendedora, tipoId);
    sinFuga(await cancelar(vendedora, p.reservaId), 200, 'cancelar');
    await correr(p.reservaId, -30, -28);
    sinFuga(await cancelar(conPin, p.reservaId), 404, 'terminada');
  });

  it('en otra sede donde también trabaja o de otra empresa: 403', async () => {
    const { tokenPin, miembroId } = await persona();
    await consultar(
      `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
      [hotelA.empresaId, miembroId, playaId],
    );
    const deAlla = await enVenta(await como('dueno', 'hotelA', playaId), 1);
    const { p, numero } = await vendida(enPlaya.llamar, deAlla.tipoId);
    for (const sede of [playaId, hotelB.sedeId]) {
      const llamar = conToken(tokenPin, sede);
      for (const r of [
        await porNumero(llamar, numero),
        await costo(llamar, p.reservaId),
        await cancelar(llamar, p.reservaId),
      ])
        sinFuga(r, 403, sede);
    }
    sinFuga(
      await cancelar(conToken(tokenPin, hotelA.sedeId), p.reservaId),
      404,
      'id de la otra sede',
    );
    expect(await enPie(p.reservaId)).toBe(true);
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1 AND sede_id = $2', [
      miembroId,
      playaId,
    ]);
  });
});

describe('topes por cuenta', () => {
  /** Cada petición alterna PIN y contraseña y cada cinco cambia de red. */
  const rafaga = (
    p: { token: string; tokenPin: string },
    n: number,
    una: (l: Llamar, i: number) => Promise<Respuesta>,
  ) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      conToken(i % 2 ? p.token : p.tokenPin, hotelA.sedeId),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!, i)));
  };
  const frenadas = (rs: readonly Respuesta[]) => {
    for (const r of rs.filter((x) => x.estado === 429)) {
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    return estados(rs);
  };

  it('recorrer números: 15 por minuto entre PIN y contraseña, aunque cambie de red', async () => {
    const p = await persona();
    expect(frenadas(await rafaga(p, 30, (l, i) => porNumero(l, 700_000 + i)))).toEqual({
      404: 15,
      429: 15,
    });
    sinFuga(await porNumero((await persona()).conPin, 700_000), 404, 'otra cuenta');
  });

  it('cancelar: 10 por minuto, los rechazos cuentan y el tope llega antes que la contraseña', async () => {
    const p = await persona();
    const { p: v } = await vendida(vendedora, tipoId);
    const rs = await rafaga(p, 20, (l) => l('POST', `${RESERVAS}/${v.reservaId}/cancelacion`, {}));
    expect(frenadas(rs)).toEqual({ 400: 10, 429: 10 });
    sinFuga(await cancelar(p.conPin, v.reservaId), 429, 'frenada');
    expect(await enPie(v.reservaId)).toBe(true);
  });

  it('consultar el costo: 60 por minuto', async () => {
    const p = await persona();
    const { p: v } = await vendida(vendedora, tipoId);
    expect(frenadas(await rafaga(p, 70, (l) => costo(l, v.reservaId)))).toEqual({
      200: 60,
      429: 10,
    });
    sinFuga(await cancelar(vendedora, v.reservaId), 200, 'otra cuenta cancela');
    choque(await costo(vendedora, v.reservaId), 'reserva.ya_cancelada');
  });
});

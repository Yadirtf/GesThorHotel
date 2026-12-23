import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { entrarCon, limpiarDispositivos, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { operador, quitarOperadores, sedeA } from './apoyo-oferta';
import {
  confirmar,
  crear,
  cuantasOrdenes,
  degradar,
  fila,
  fotoOrden,
  ORDENES,
  orden,
  ordenConPago,
  pagar,
  pagoDe,
  pedido,
  promover,
  publicarVenta,
  rechaza,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { abrirConPin, personaConPin } from './apoyo-pin';
import { enviar } from './apoyo-oferta';
import { conCookie, deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede contratar y pagar el plan (#75): solo el dueño, con contraseña, y solo lo de su empresa. */
const { hotelA, hotelB } = inject('entorno');
let venta: Venta;
let ana: string;
let beto: string;
let refreshDeAna: string;
let deAna: { ordenId: string; referencia: string };

/** Se paga por todas las sedes activas (#82): con una sola, los montos son los de los demás ataques. */
const segundasSedes = (estado: 'activa' | 'inactiva') =>
  consultar('UPDATE sedes SET estado = $1 WHERE id = ANY($2)', [
    estado,
    [hotelA.sedeSinRol, hotelB.sedeSinRol],
  ]);

usarIpsDesde(20);
beforeAll(async () => {
  await quitarOperadores();
  await segundasSedes('inactiva');
  venta = await publicarVenta();
  const sesion = await entrarCon(hotelA);
  [ana, refreshDeAna] = [sesion.token, sesion.refresh];
  beto = (await entrarCon(hotelB)).token;
  deAna = await ordenConPago(ana, venta);
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarDispositivos();
  await degradar();
  await segundasSedes('activa');
});

/** Las cuatro rutas sobre la orden de Ana, con la transacción que la dejaría pagada. */
const lasCuatro = async (token: string | null) => [
  await crear(token, pedido(ana, venta)),
  await ver(token, deAna.ordenId),
  await pagar(token, deAna.ordenId),
  await confirmar(token, deAna.ordenId, transaccion('APPROVED', deAna.referencia)),
];

describe('quién entra', () => {
  it('sin sesión, solo con la cookie, o con un token inventado o alterado: 401', async () => {
    const [cabeza, cuerpo, firma] = ana.split('.') as [string, string, string];
    const claims = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    const con = (cambios: object) =>
      Buffer.from(JSON.stringify({ ...claims, ...cambios })).toString('base64url');
    const sinFirma = Buffer.from('{"alg":"none"}').toString('base64url');
    const antes = [await fotoOrden(deAna.ordenId), await cuantasOrdenes()];
    for (const token of [
      null,
      'a.b.c',
      `${sinFirma}.${cuerpo}.`,
      `${cabeza}.${con({ exp: 4_102_444_800 })}.${firma}`,
      `${cabeza}.${con({ empresaId: hotelB.empresaId })}.${firma}`,
    ])
      for (const r of await lasCuatro(token)) rechaza(r, 401, `token ${String(token)}`);
    const conSoloCookie = await pedir('POST', `${ORDENES}/${deAna.ordenId}/pagos`, {
      cabeceras: { ...deLaApp(), ...conCookie(refreshDeAna), ...sedeA() },
      desde: ipNueva(),
    });
    rechaza(conSoloCookie, 401, 'solo la cookie');
    expect([await fotoOrden(deAna.ordenId), await cuantasOrdenes()]).toEqual(antes);
  });

  it('administrador y recepción del mismo hotel: 403 y nada cambia', async () => {
    const antes = [await fotoOrden(deAna.ordenId), await cuantasOrdenes()];
    for (const persona of [hotelA.administrador, hotelA.recepcion]) {
      const { token } = await entrarCon(persona);
      for (const r of await lasCuatro(token)) rechaza(r, 403, 'sin ser dueño');
      const sede = await enviar(token, 'GET', `${ORDENES}/${deAna.ordenId}`, undefined, sedeA());
      rechaza(sede, 403, 'con su sede');
    }
    expect([await fotoOrden(deAna.ordenId), await cuantasOrdenes()]).toEqual(antes);
  });

  it('una sesión de PIN no paga, ni siquiera si a la persona la vuelven dueña', async () => {
    const caja = await marcado(ana);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    const antes = [await fotoOrden(deAna.ordenId), await cuantasOrdenes()];
    for (const r of await lasCuatro(token))
      rechaza(r, 403, 'con PIN', 'cuenta.requiere_contrasena');
    await promover(luis.cuentaId);
    for (const r of await lasCuatro(token)) expect([401, 403], r.texto).toContain(r.estado);
    expect([await fotoOrden(deAna.ordenId), await cuantasOrdenes()]).toEqual(antes);
  });

  it('el operador de la plataforma no ve ni paga la orden de un hotel ajeno', async () => {
    const { token } = await operador(hotelB.administrador);
    for (const r of await lasCuatro(token)) rechaza(r, 403, 'operador');
  });
});

describe('la orden de otro hotel', () => {
  it('ver, pagar y confirmar dan el mismo 404 que una que no existe', async () => {
    const antes = await fotoOrden(deAna.ordenId);
    const inventada = randomUUID();
    const tx = transaccion('APPROVED', deAna.referencia);
    for (const [ajena, nada] of [
      [await ver(beto, deAna.ordenId), await ver(beto, inventada)],
      [await pagar(beto, deAna.ordenId), await pagar(beto, inventada)],
      [await confirmar(beto, deAna.ordenId, tx), await confirmar(beto, inventada, tx)],
      [await confirmar(beto, deAna.ordenId), await confirmar(beto, inventada)],
    ] as const) {
      rechaza(ajena, 404, 'ajena', 'orden.no_encontrada');
      expect(ajena.json?.mensaje).toEqual(nada.json?.mensaje);
      expect(nada.estado).toBe(404);
    }
    expect(await fotoOrden(deAna.ordenId)).toEqual(antes);
  });

  it('ni con la sede o la empresa del otro en las cabeceras, la consulta o el cuerpo', async () => {
    const ruta = `${ORDENES}/${deAna.ordenId}?empresaId=${hotelA.empresaId}`;
    for (const cabeceras of [
      sedeA(),
      { 'X-Gesthor-Sede': hotelB.sedeId, 'X-Gesthor-Empresa': hotelA.empresaId },
    ]) {
      const r = await enviar(beto, 'GET', ruta, undefined, cabeceras);
      expect([403, 404], r.texto).toContain(r.estado);
    }
    rechaza(
      await crear(beto, pedido(beto, venta, { empresaId: hotelA.empresaId })),
      400,
      'empresaId',
    );
  });

  it('crear con el mismo id hace la propia: no muestra, cambia ni bloquea la del otro', async () => {
    const [antes] = await fotoOrden(deAna.ordenId);
    const cuerpo = pedido(beto, venta, {
      ordenId: deAna.ordenId,
      sedes: [fila(beto, 50)],
    });
    const r = await crear(beto, cuerpo);
    expect(r.estado, r.texto).toBe(200);
    expect(r.json).toMatchObject({ total: '357000.00', pago: null, estado: 'pendiente' });
    const despues = await fotoOrden(deAna.ordenId);
    expect(despues).toHaveLength(2);
    expect(despues).toContainEqual(antes);
  });

  it('la transacción aprobada de Ana no paga la orden de Beto, ni al revés', async () => {
    const ordenId = await orden(beto, venta);
    await pagar(beto, ordenId);
    const antes = [await fotoOrden(ordenId), await fotoOrden(deAna.ordenId)];
    const r = await confirmar(beto, ordenId, transaccion('APPROVED', deAna.referencia));
    rechaza(r, 409, 'referencia ajena', 'pago.de_otra_orden');
    expect(r.texto).not.toContain(deAna.referencia);
    const deBeto = pagoDe(await ver(beto, ordenId))!.referencia;
    const alReves = await confirmar(ana, deAna.ordenId, transaccion('APPROVED', deBeto));
    rechaza(alReves, 409, 'al revés', 'pago.de_otra_orden');
    expect([await fotoOrden(ordenId), await fotoOrden(deAna.ordenId)]).toEqual(antes);
  });
});

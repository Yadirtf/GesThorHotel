import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { correr } from './apoyo-cambios';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado } from './apoyo-dispositivos';
import {
  alojado,
  eventosDeFirma,
  firmada,
  firmar,
  hoja,
  inventada,
  limpiarFirmas,
  noHay,
  pedidoDe,
  quienFirma,
  sinFirmar,
  sinFuga,
  verFirma,
} from './apoyo-firmas';
import { estados } from './apoyo-habitaciones';
import { type Leido, ponerContacto } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { enSede, limpiasEnVenta } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La firma de llegada con PIN en un equipo compartido (#98): se pide, no se ve; y los topes por cuenta. */
const { hotelA } = inject('entorno');
let caja: Marcado;
let rosa: Llamar;
let t: TipoSembrado;
let leido: Leido;
let turno = 0;

usarIpsDesde(31744);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFirmas();
  t = await limpiasEnVenta(await como('dueno'), 6);
  caja = await marcado((await entrarCon(hotelA)).token);
  rosa = (await recepcionistas(1))[0]!.llamar;
  leido = await ponerContacto('hotelA');
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarFirmas();
});
async function persona() {
  const p = await personaConPin();
  const { token: tokenPin } = await abrirConPin(caja.cookie, p);
  return { tokenPin, token: p.sesion.token, cuentaId: p.cuentaId, conPin: enSede(tokenPin) };
}
const nuevo = async () => alojado(rosa, t.tipoId, t.ids[(turno += 1)]!, await quienFirma(leido));

describe('con PIN', () => {
  it('se firma a nombre de quien entró; verla pide la contraseña, exista o no', async () => {
    const { conPin, tokenPin, cuentaId } = await persona();
    const a = await nuevo();
    await firmada(conPin, a);
    expect(await eventosDeFirma(a.id)).toMatchObject([
      { tipo: 'reservas.hoja-firmada', usuario: cuentaId },
    ]);
    // Ya firmada, el estado no trae ni el nombre ni la huella.
    const r = await hoja(conPin, a.id);
    sinFuga(r, 200, 'firmada');
    expect(r.json).toMatchObject({ porFirmar: null, firmada: { seVe: true } });
    expect(r.texto).not.toMatch(/qx|huella/);
    await sinFirmar(async () => {
      for (const id of [a.id, randomUUID(), 'x']) {
        const v = await verFirma(conPin, id, a.llegadaId);
        sinFuga(v, 403, 'ver');
        expect(v.json?.codigo).toBe('cuenta.requiere_contrasena');
      }
      const alla = enSede(tokenPin, hotelA.sedeSinRol);
      for (const x of [await hoja(alla, a.id), await firmar(alla, a.id, inventada())])
        sinFuga(x, 403, 'otra sede');
    });
  });

  it('una terminada responde como inventada, también para repetir su firma', async () => {
    const { conPin } = await persona();
    const [firme, sinFirma] = [await nuevo(), await nuevo()];
    const { cuerpo } = await firmada(conPin, firme);
    const otro = await pedidoDe(conPin, sinFirma);
    await correr(firme.id, -3, -1);
    await correr(sinFirma.id, -3, -1);
    await sinFirmar(async () => {
      for (const [id, p] of [
        [firme.id, cuerpo],
        [sinFirma.id, otro.cuerpo],
        [randomUUID(), cuerpo],
      ] as const) {
        noHay(await hoja(conPin, id), 'hoja', 'reserva.no_encontrada');
        noHay(await firmar(conPin, id, p), 'firmar', 'reserva.no_encontrada');
      }
    });
  });
});

describe('topes por cuenta', () => {
  type Una = (l: Llamar) => Promise<Respuesta>;
  /** De a cinco por red, y alternando PIN y contraseña si se puede. */
  const rafaga = (p: { token: string; tokenPin?: string }, n: number, una: Una) => {
    const redes = Array.from({ length: Math.ceil(n / 5) }, (_, i) =>
      enSede(i % 2 && p.tokenPin ? p.tokenPin : p.token),
    );
    return Promise.all(Array.from({ length: n }, (_, i) => una(redes[Math.floor(i / 5)]!)));
  };
  it('60 hojas y 20 firmas por minuto y 30 vistas por hora, sumando PIN, contraseña y redes', async () => {
    const [p, otra, a] = [await persona(), await persona(), await nuevo()];
    const hojas = await rafaga(p, 70, (l) => hoja(l, a.id));
    expect(estados(hojas)).toEqual({ 200: 60, 429: 10 });
    const firmas = await rafaga(p, 30, (l) => firmar(l, a.id, {}));
    expect(estados(firmas)).toEqual({ 400: 20, 429: 10 });
    await firmada(rosa, a);
    // De a pocas: las que se ven comparten el turno de la sede.
    const vistas: Respuesta[] = [];
    for (let i = 0; i < 4; i += 1)
      vistas.push(...(await rafaga({ token: p.token }, 10, (l) => verFirma(l, a.id, a.llegadaId))));
    expect(estados(vistas)).toEqual({ 200: 30, 429: 10 });
    for (const r of [...hojas, ...firmas, ...vistas].filter((x) => x.estado === 429)) {
      sinFuga(r, 429, 'tope');
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
    }
    // Cada vista dejó su constancia, y el tope de una persona no frena a otra.
    const { cuentaId } = p;
    const constancias = (await eventosDeFirma(a.id)).filter((e) => e.usuario === cuentaId);
    expect(constancias).toHaveLength(30);
    sinFuga(await verFirma(enSede(otra.token), a.id, a.llegadaId), 200, 'otra persona');
  });
});

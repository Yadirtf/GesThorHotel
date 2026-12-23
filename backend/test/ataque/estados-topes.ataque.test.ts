import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { comoRol, tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import { cambiosDe, dejar, marcar, personalCon, sinRastro, TABLERO } from './apoyo-estados';
import { estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir una cuenta (#81): 60 vistas por minuto; 60 cambios por minuto y 600 por hora. */
const { hotelA } = inject('entorno');
let tipo: TipoSembrado;
let personal: Empleado[];

usarIpsDesde(100);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await tipoCon(await como('administrador'), 1);
  personal = [];
  for (let i = 0; i < 4; i += 1) personal.push(await personalCon('ama-de-llaves'));
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** De diez en diez, cambiando de red como quien quiere saltarse el límite por IP. */
async function rotando(
  { token }: Empleado,
  veces: number,
  intento: (llamar: Llamar) => Promise<Respuesta>,
): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, hotelA.sedeId);
    rs.push(...(await Promise.all(Array.from({ length: 10 }, () => intento(llamar)))));
  }
  return rs;
}
const cambio = (llamar: Llamar) => marcar(llamar, tipo.ids[0]!, 'limpia');

describe('topes por cuenta', () => {
  it('ver: 60 por minuto aunque cambie de red; agotarlo no impide cambiar', async () => {
    const [e] = personal as [Empleado];
    const rs = await rotando(e, 80, (llamar) => llamar('GET', TABLERO));
    expect(estados(rs)).toEqual({ 200: 60, 429: 20 });
    const frenada = rs.find((r) => r.estado === 429)!;
    sinRastro(frenada, 429, 'ver');
    expect(frenada.json?.codigo).toBe('solicitud.limite_cuenta');
    await dejar(e.llamar, tipo.ids[0]!, 'limpia');
  });

  it('cambiar: 60 por minuto y 600 por hora, sin dejar eventos; otra cuenta sigue', async () => {
    const [, abusa, normal, otra] = personal as [Empleado, Empleado, Empleado, Empleado];
    const muchas = await rotando(abusa, 610, cambio);
    expect(estados(muchas)).toEqual({ 204: 60, 429: 550 });
    expect(estados(await rotando(normal, 70, cambio))).toEqual({ 204: 60, 429: 10 });
    expect(await cambiosDe(tipo.ids[0]!)).toHaveLength(1);
    sinRastro(await cambio(otra.llamar), 204, 'otra cuenta');
    sinRastro(await abusa.llamar('GET', TABLERO), 200, 'mirar sigue');
    await esperar(61_000);
    const vuelve = async (e: Empleado) => (await cambio(conToken(e.token, hotelA.sedeId))).estado;
    expect([await vuelve(normal), await vuelve(abusa)]).toEqual([204, 429]);
  }, 150_000);

  it('un intento rechazado también gasta cupo', async () => {
    const e = await personalCon('ama-de-llaves');
    const rs = await rotando(e, 70, (llamar) =>
      llamar('PUT', `/api/v1/habitaciones/${tipo.ids[0]}/estado`, {}),
    );
    expect(estados(rs)).toEqual({ 400: 60, 429: 10 });
  });
});

describe('un abuso no frena a los demás', () => {
  it('sesenta cambios a la vez sobre una habitación: el otro hotel responde en menos de un segundo', async () => {
    const e = await personalCon('ama-de-llaves');
    const b = await como('dueno', 'hotelB');
    const redes = Array.from({ length: 6 }, () => conToken(e.token, hotelA.sedeId));
    const rafaga = Array.from({ length: 60 }, (_, i) =>
      marcar(redes[i % 6]!, tipo.ids[0]!, i % 2 ? 'limpia' : 'sucia', i % 2 ? 'sucia' : 'limpia'),
    );
    const inicio = performance.now();
    sinRastro(await b('GET', TABLERO), 200, 'hotel B');
    expect(performance.now() - inicio).toBeLessThan(1000);
    for (const r of await Promise.all(rafaga)) sinRastro(r, 204, 'ráfaga');
  });

  /** Editar el inventario espera su turno sin conexión (EscriturasPorSede); marcar espera con una de las diez. */
  it('doce cambios esperando una habitación retenida no dejan sin conexiones al otro hotel', async () => {
    const e = await personalCon('ama-de-llaves');
    const b = await como('dueno', 'hotelB');
    const { empresaId, sedeId } = hotelA;
    const espera: Promise<Respuesta>[] = [];
    const respondio = await comoRol({ empresaId, activa: sedeId }, async (c) => {
      await c.query('SELECT 1 FROM habitaciones WHERE id = $1 FOR NO KEY UPDATE', [tipo.ids[0]]);
      for (let i = 0; i < 12; i += 1) espera.push(cambio(e.llamar));
      await esperar(300);
      const otro = b('GET', TABLERO).then((r) => r.estado);
      return Promise.race([otro, esperar(2_000, 'sin respuesta en 2 s')]);
    });
    await Promise.all(espera);
    expect(respondio).toBe(200);
  });
});

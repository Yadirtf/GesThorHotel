import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  marcado,
  renovar,
  type Sesion,
  sidDe,
  yo,
} from './apoyo-dispositivos';
import { estados, registroDesde } from './apoyo-habitaciones';
import {
  abrirConPin,
  conPin,
  contadores,
  definirPin,
  limpiarPines,
  personaConPin,
  pinNuevo,
  vivasConPin,
} from './apoyo-pin';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, pedir, usarIpsDesde } from './cliente';

/** Entrar con PIN (#66) en el mismo instante en que se quita el dispositivo, se da de baja o se cambia el PIN. */
const marca = registroDesde().length;
let dueno: Sesion;

usarIpsDesde(110);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(inject('entorno').hotelA);
});
afterAll(limpiarPines);

describe('a la vez', () => {
  it('entrar con PIN mientras se quita el dispositivo, se da de baja o se cambia el PIN: nada queda vivo ni da 500', async () => {
    for (const accion of ['quitar', 'baja', 'cambiar', 'renovar'] as const) {
      const p = await personaConPin();
      const d = await marcado(dueno.token);
      const s = await abrirConPin(d.cookie, p);
      const cookie = `__Host-gesthor_sesion=${s.refresh}`;
      const duena = await como('dueno');
      const cortar = {
        quitar: () => con(dueno.token, 'POST', `${DISPOSITIVOS}/${d.id}/revocar`),
        baja: () => duena('POST', `/api/v1/equipo/${p.miembroId}/desactivar`),
        cambiar: () => definirPin(p.sesion.token, pinNuevo(p.pin), p.contrasena),
        renovar: () => renovar(s.refresh),
      }[accion];
      const entradas = Array.from({ length: 4 }, () =>
        conPin(d.cookie, p.miembroId, p.pin, { cookie }),
      );
      const rs = await Promise.all([
        ...entradas,
        cortar(),
        entrarCon(p, `${deDispositivo(d.cookie)}; ${cookie}`).then(
          () => yo(p.sesion.token),
          () => yo(p.sesion.token),
        ),
        ...entradas.map(() => yo(s.token)),
      ]);
      const raros = Object.keys(estados(rs)).filter((e) => Number(e) >= 500 && e !== '503');
      expect(raros, accion).toEqual([]);
      if (accion !== 'renovar') {
        // Tras el corte, las sesiones que ganaron la carrera cayeron con él.
        const abiertas = rs.slice(0, 4).filter((r) => r.estado === 200);
        for (const r of abiertas) {
          const token = r.json?.tokenAcceso as string;
          if (accion !== 'cambiar')
            expect((await yo(token)).estado, `${accion} ${sidDe(token)}`).toBe(401);
        }
        if (accion !== 'cambiar') expect(await vivasConPin(p.cuentaId), accion).toBe(0);
      }
    }
    expect(registroDesde(marca)).not.toMatch(/deadlock|40P01/);
  });

  /** Los 503 no comprobaron el PIN: si cuentan, una ola de fuera bloquea a quien lo escribe bien. */
  it('en plena ola de inicios de sesión, el PIN bueno que recibe 503 no gasta intentos', async () => {
    const p = await personaConPin();
    const d = await marcado(dueno.token);
    let saturados = 0;
    for (let ronda = 0; ronda < 5; ronda += 1) {
      const ola = Array.from({ length: 120 }, (_, i) =>
        pedir('POST', '/api/v1/sesion', {
          cuerpo: { correo: `nadie-${randomUUID()}@gesthor.test`, contrasena: 'x' },
          cabeceras: deLaApp(),
          // Lejos de las primeras IP, donde otros archivos miden el limitador.
          desde: 120 + i,
        }),
      );
      for (let i = 0; i < 12; i += 1)
        if ((await conPin(d.cookie, p.miembroId, p.pin)).estado === 503) saturados += 1;
      await Promise.all(ola);
    }
    const { dispositivo, personas } = await contadores(d.id);
    expect(personas[0]?.fallos, `${saturados} respuestas 503, ${dispositivo} contadas`).toBe(0);
    await abrirConPin(d.cookie, p);
  });
});

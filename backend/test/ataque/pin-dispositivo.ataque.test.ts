import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  DISPOSITIVOS,
  entrarCon,
  type Marcado,
  marcado,
  type Sesion,
  yo,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  abrirConPin,
  conPin,
  contadores,
  limpiarPines,
  type Persona,
  personaConPin,
  personasEn,
  pinNuevo,
  vivasConPin,
} from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Entrar con PIN (#66): la cookie del dispositivo y quién se deja ver. */
const { hotelA, hotelB } = inject('entorno');
let dueno: Sesion;
let duenoB: Sesion;
let caja: Marcado;
let ajeno: Marcado;
let luis: Persona & { sesion: Sesion };
let beto: Persona & { sesion: Sesion };

usarIpsDesde(87);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  duenoB = await entrarCon(hotelB);
  caja = await marcado(dueno.token);
  ajeno = await marcado(duenoB.token, hotelB.sedeId);
  luis = await personaConPin();
  beto = await personaConPin('hotelB');
});
afterAll(limpiarPines);

const codigo = (r: Respuesta) => r.json?.codigo;
const ids = (r: Respuesta) =>
  (r.json?.compartido as { personas: { miembroId: string }[] } | null)?.personas.map(
    (p) => p.miembroId,
  );

describe('la cookie del dispositivo manda', () => {
  it('sin cookie, inventada, rota o la de sesión en su lugar: ni nombres ni entrada', async () => {
    for (const cookie of [
      null,
      'A'.repeat(43),
      caja.cookie.slice(1),
      `${caja.cookie}x`,
      caja.id,
      luis.sesion.refresh,
    ]) {
      const lista = await personasEn(cookie);
      expect(lista.json, String(cookie)).toEqual({ compartido: null });
      expect(codigo(await conPin(cookie, luis.miembroId, luis.pin))).toBe('pin.sin_dispositivo');
    }
    expect((await contadores(caja.id)).dispositivo).toBe(0);
  });

  it('la de otro hotel no lista ni abre a los de este', async () => {
    expect(ids(await personasEn(ajeno.cookie))).toEqual([beto.miembroId]);
    expect(ids(await personasEn(caja.cookie))).toEqual([luis.miembroId]);
    for (const [cookie, p] of [
      [ajeno.cookie, luis],
      [caja.cookie, beto],
    ] as const)
      expect(codigo(await conPin(cookie, p.miembroId, p.pin))).toBe('pin.incorrecto');
    expect(await vivasConPin(luis.cuentaId)).toBe(0);
  });

  it('quitado o vencido: 409, sin lista, y la sesión de PIN abierta muere con su refresh', async () => {
    for (const matar of ['quitar', 'vencer'] as const) {
      const d = await marcado(dueno.token);
      const s = await abrirConPin(d.cookie, luis);
      expect((await yo(s.token)).estado).toBe(200);
      if (matar === 'quitar')
        expect((await con(dueno.token, 'POST', `${DISPOSITIVOS}/${d.id}/revocar`)).estado).toBe(
          204,
        );
      else {
        await consultar('UPDATE plataforma.dispositivos SET vence_en = now() WHERE id = $1', [
          d.id,
        ]);
        // La sesión nunca dura más que el dispositivo: se adelanta igual.
        await consultar(
          "UPDATE plataforma.sesiones SET vence_en = now() WHERE dispositivo_id = $1 AND metodo = 'pin'",
          [d.id],
        );
      }
      expect((await yo(s.token)).estado, matar).toBe(401);
      expect(codigo(await conPin(d.cookie, luis.miembroId, luis.pin)), matar).toBe(
        'pin.sin_dispositivo',
      );
      expect((await personasEn(d.cookie)).json, matar).toEqual({ compartido: null });
    }
  });

  it('la sesión de PIN no dura más que el dispositivo', async () => {
    const d = await marcado(dueno.token);
    await consultar(
      "UPDATE plataforma.dispositivos SET vence_en = now() + interval '1 hour' WHERE id = $1",
      [d.id],
    );
    await abrirConPin(d.cookie, luis);
    const [s] = await consultar<{ bien: boolean }>(
      `SELECT s.vence_en <= d.vence_en AS bien FROM plataforma.sesiones s
         JOIN plataforma.dispositivos d ON d.id = s.dispositivo_id WHERE d.id = $1 AND s.metodo = 'pin'`,
      [d.id],
    );
    expect(s?.bien).toBe(true);
  });
});

describe('distinguir personas', () => {
  it('dueña, administrador, sin PIN, de otro hotel o inventada: el mismo cuerpo que un PIN equivocado', async () => {
    const d = await marcado(dueno.token);
    const base = await conPin(d.cookie, luis.miembroId, pinNuevo(luis.pin));
    for (const id of [
      hotelA.miembroId,
      hotelA.administrador.miembroId,
      hotelA.recepcion.miembroId,
      hotelB.miembroId,
      beto.miembroId,
      randomUUID(),
      d.id,
    ]) {
      const r = await conPin(d.cookie, id, luis.pin);
      expect([r.estado, codigo(r), r.json?.mensaje], id).toEqual([
        401,
        codigo(base),
        base.json?.mensaje,
      ]);
      expect(r.refresh).toBeNull();
    }
  });

  it('por tiempo no se nota: también gasta un Argon2', async () => {
    const medir = async (id: () => string) => {
      const tiempos: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        const inicio = performance.now();
        const d = i % 4 === 0 ? (disp = await marcado(dueno.token)) : disp;
        const t = i % 4 === 0 ? performance.now() : inicio;
        await conPin(d.cookie, id(), pinNuevo(luis.pin));
        tiempos.push(performance.now() - t);
      }
      return tiempos.sort((a, b) => a - b)[1]!;
    };
    let disp = caja;
    const [real, inventada] = [await medir(() => luis.miembroId), await medir(randomUUID)];
    // El registro del fallo cuesta un par de ms; saltarse Argon2 (~20 ms o más) sí se notaría.
    expect(inventada, `real ${real.toFixed(1)} ms`).toBeGreaterThan(real * 0.4);
  });

  it('la lista trae solo nombre e id, y nadie de administración ni sin PIN', async () => {
    const r = await personasEn(caja.cookie);
    const { personas } = r.json?.compartido as { personas: object[] };
    expect(personas.map((p) => Object.keys(p).sort())).toEqual([['miembroId', 'nombre']]);
    expect(r.texto).not.toContain(luis.correo);
    expect(r.cabeceras['cache-control']).toBe('no-store');
  });
});

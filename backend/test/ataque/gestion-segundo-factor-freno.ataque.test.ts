import { describe, expect, it } from 'vitest';
import {
  administradoraConSesion,
  conToken,
  credencialesApp,
  RUTA_CAMBIO,
  RUTA_CODIGOS,
  RUTA_ESTADO,
} from './apoyo-gestion-segundo-factor';
import {
  codigoApp,
  codigoMalo,
  desafioDe,
  enBase,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';

/** Fuerza bruta y reuso de códigos al reautenticar (#176): el freno es el mismo de entrar. */
const fallosDe = async (cuentaId: string) =>
  (
    await enBase<{ fallos: number }>(
      'SELECT fallos FROM plataforma.segundos_factores WHERE cuenta_id = $1',
      [cuentaId],
    )
  )[0]?.fallos;

describe('fuerza bruta desde una sesión robada', () => {
  it('5 fallos seguidos cierran el freno con 429 y Retry-After; luego ni el código correcto sirve', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const estados: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const r = await conToken(sesion.token, 'POST', i % 2 ? RUTA_CAMBIO : RUTA_CODIGOS, {
        contrasena: cuenta.contrasena,
        codigo: codigoMalo(cuenta.secreto, 100 + i),
      });
      estados.push(r.estado);
      if (r.estado === 429) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    }
    expect(estados).toEqual([403, 403, 403, 403, 429, 429]);
    const bueno = await conToken(sesion.token, 'POST', RUTA_CODIGOS, credencialesApp(cuenta));
    expect(bueno.estado).toBe(429);
    expect(bueno.json?.codigosRecuperacion).toBeUndefined();
    const recuperacion = await conToken(sesion.token, 'POST', RUTA_CODIGOS, {
      contrasena: cuenta.contrasena,
      codigoRecuperacion: cuenta.codigosRecuperacion[0],
    });
    expect(recuperacion.estado).toBe(429);
    // Es el freno de la cuenta: tampoco se puede entrar con el código mientras dure.
    await olvidarPaso(cuenta.cuentaId);
    const { desafio } = desafioDe(
      await entrarCon(cuenta.usuario, cuenta.contrasena),
      'segundo-factor',
    );
    expect((await verificar({ desafio, codigo: codigoApp(cuenta.secreto) })).estado).toBe(429);
  });

  it('una ráfaga en paralelo de 25 intentos desde IP distintas cuenta 5 como mucho', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const rafaga = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        conToken(sesion.token, 'POST', i % 2 ? RUTA_CAMBIO : RUTA_CODIGOS, {
          contrasena: i % 3 ? cuenta.contrasena : `adivina-${i}`,
          codigo: codigoMalo(cuenta.secreto, 2000 + i),
        }),
      ),
    );
    expect(rafaga.every((r) => [403, 429].includes(r.estado))).toBe(true);
    expect(rafaga.filter((r) => r.estado === 403).length).toBeLessThanOrEqual(4);
    expect(rafaga.every((r) => r.json?.codigosRecuperacion === undefined)).toBe(true);
    expect(await fallosDe(cuenta.cuentaId)).toBe(5);
    const bueno = await conToken(sesion.token, 'POST', RUTA_CODIGOS, credencialesApp(cuenta));
    expect(bueno.estado).toBe(429);
  });

  it('una ráfaga que incluye el código correcto en medio de los malos no pasa de 5 intentos', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cuerpos = Array.from({ length: 12 }, (_, i) =>
      i === 11
        ? credencialesApp(cuenta)
        : { contrasena: cuenta.contrasena, codigo: codigoMalo(cuenta.secreto, 3000 + i) },
    );
    const r = await Promise.all(
      cuerpos.map((c) => conToken(sesion.token, 'POST', RUTA_CODIGOS, c)),
    );
    const efectivos = r.filter((x) => x.estado !== 429);
    expect(efectivos.length).toBeLessThanOrEqual(5);
  });
});

describe('reuso de códigos', () => {
  it('el código con que se entró no reautentica, y el de reautenticar no sirve dos veces ni para entrar', async () => {
    const { cuenta } = await administradoraConSesion();
    await olvidarPaso(cuenta.cuentaId);
    const alEntrar = codigoApp(cuenta.secreto);
    const paso = desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'segundo-factor');
    const entrada = await verificar({ desafio: paso.desafio, codigo: alEntrar });
    const token = entrada.json?.tokenAcceso as string;
    const { contrasena } = cuenta;
    const conElDeEntrar = await conToken(token, 'POST', RUTA_CODIGOS, {
      contrasena,
      codigo: alEntrar,
    });
    expect(conElDeEntrar.estado).toBe(403);
    const adelante = codigoApp(cuenta.secreto, 1);
    const ok = await conToken(token, 'POST', RUTA_CODIGOS, { contrasena, codigo: adelante });
    expect(ok.estado).toBe(200);
    const otraVez = await conToken(token, 'POST', RUTA_CAMBIO, { contrasena, codigo: adelante });
    expect(otraVez.estado).toBe(403);
    expect(otraVez.json?.secreto).toBeUndefined();
    const { desafio } = desafioDe(await entrarCon(cuenta.usuario, contrasena), 'segundo-factor');
    expect((await verificar({ desafio, codigo: adelante })).estado).toBe(401);
  });

  it('carrera: el mismo código válido en paralelo regenera una sola vez', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cuerpo = credencialesApp(cuenta);
    const r = await Promise.all(
      [1, 2, 3, 4].map(() => conToken(sesion.token, 'POST', RUTA_CODIGOS, cuerpo)),
    );
    expect(r.filter((x) => x.estado === 200)).toHaveLength(1);
    expect(r.every((x) => [200, 403].includes(x.estado))).toBe(true);
  });

  it('carrera con un código de recuperación: se gasta una sola vez', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cuerpo = {
      contrasena: cuenta.contrasena,
      codigoRecuperacion: cuenta.codigosRecuperacion[2],
    };
    const r = await Promise.all(
      [1, 2, 3, 4].map(() => conToken(sesion.token, 'POST', RUTA_CODIGOS, cuerpo)),
    );
    expect(r.filter((x) => x.estado === 200)).toHaveLength(1);
  });

  it('tras regenerar, los códigos anteriores ya no abren sesión y los nuevos sí (una vez)', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const r = await conToken(sesion.token, 'POST', RUTA_CODIGOS, credencialesApp(cuenta));
    expect(r.estado).toBe(200);
    expect(r.cabeceras['cache-control']).toContain('no-store');
    const nuevos = r.json?.codigosRecuperacion as string[];
    expect(new Set(nuevos).size).toBe(10);
    expect(nuevos.some((c) => cuenta.codigosRecuperacion.includes(c))).toBe(false);
    const d1 = desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'segundo-factor');
    const viejo = await verificar({
      desafio: d1.desafio,
      codigoRecuperacion: cuenta.codigosRecuperacion[5],
    });
    expect(viejo.estado).toBe(401);
    const nuevo = await verificar({ desafio: d1.desafio, codigoRecuperacion: nuevos[0] });
    expect(nuevo.estado).toBe(200);
    const estado = await conToken(nuevo.json?.tokenAcceso as string, 'GET', RUTA_ESTADO);
    expect(estado.json?.codigosRestantes).toBe(9);
  });
});

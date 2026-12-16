import { describe, expect, inject, it } from 'vitest';
import {
  administradoraInscrita,
  codigoApp,
  codigoMalo,
  desafioDe,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';
import { ipNueva } from './cliente';

/** Ataques al segundo paso de entrar (#62) con la contraseña ya robada: falta el código. */
const codigoDe = (r: { json: Record<string, unknown> | null }) => r.json?.codigo;

describe('la contraseña sola nunca da sesión', () => {
  it('dueña y administradora con contraseña: solo un desafío, sin token, sin cookie y sin caché', async () => {
    const { hotelA } = inject('entorno');
    for (const c of [hotelA, hotelA.administrador]) {
      const r = await entrarCon(c.correo, c.contrasena);
      const paso = desafioDe(r, 'segundo-factor');
      expect(Object.keys(r.json ?? {}).sort()).toEqual(['desafio', 'estado', 'venceEn']);
      expect(paso.desafio).toMatch(/^[\w-]{43}$/);
      expect(r.refresh).toBeNull();
      expect(r.cabeceras['set-cookie']).toBeUndefined();
      expect(r.cabeceras['cache-control']).toContain('no-store');
    }
  });
});

describe('fuerza bruta del código', () => {
  it('el freno es por cuenta: 5 fallos repartidos en desafíos e IP distintas la frenan con 429', async () => {
    const c = await administradoraInscrita();
    const estados: number[] = [];
    for (const intentos of [3, 2]) {
      const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
      for (let i = 0; i < intentos; i += 1) {
        const r = await verificar({ desafio, codigo: codigoMalo(c.secreto, estados.length) });
        estados.push(r.estado);
        if (r.estado === 429) expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
      }
    }
    expect(estados).toEqual([401, 401, 401, 401, 429]);
    // Con el freno cerrado no sirve ni el código correcto ni uno de recuperación, desde otra IP y desafío.
    await olvidarPaso(c.cuentaId);
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    const bueno = await verificar({ desafio, codigo: codigoApp(c.secreto) });
    expect(bueno.estado).toBe(429);
    expect(bueno.refresh).toBeNull();
    const recuperacion = await verificar({ desafio, codigoRecuperacion: c.codigosRecuperacion[0] });
    expect(recuperacion.estado).toBe(429);
  });

  it('una ráfaga en paralelo de 30 códigos en 6 desafíos no abre sesión y deja la cuenta frenada', async () => {
    const c = await administradoraInscrita();
    const desafios: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      desafios.push(desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor').desafio);
    }
    const rafaga = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        verificar({ desafio: desafios[i % 6], codigo: codigoMalo(c.secreto, 1000 + i) }),
      ),
    );
    expect(rafaga.every((r) => [401, 429].includes(r.estado))).toBe(true);
    expect(rafaga.every((r) => r.refresh === null)).toBe(true);
    await olvidarPaso(c.cuentaId);
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    expect((await verificar({ desafio, codigo: codigoApp(c.secreto) })).estado).toBe(429);
  });

  it('un desafío admite 5 intentos: el sexto, aunque traiga el código correcto, ya no sirve', async () => {
    const c = await administradoraInscrita();
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    // Formas inválidas también gastan intento (y pesan en el freno): ninguna abre la puerta.
    for (const codigo of ['abcdef', '12345', '1234567']) {
      expect((await verificar({ desafio, codigo })).estado).toBe(401);
    }
    // Un acierto antes del quinto fallo vale y olvida el freno; aquí se prueba el tope del desafío.
    const cuarto = await verificar({ desafio, codigo: codigoMalo(c.secreto, 7) });
    expect(cuarto.estado).toBe(401);
    const quinto = await verificar({ desafio, codigo: codigoMalo(c.secreto, 8) });
    expect(quinto.estado).toBe(429);
    const sexto = await verificar({ desafio, codigo: codigoApp(c.secreto) });
    expect(sexto.estado).toBe(401);
    expect(codigoDe(sexto)).toBe('sesion.desafio_invalido');
  });
});

describe('reuso del código y del desafío', () => {
  it('el mismo código no sirve dos veces, ni en otro desafío ni desde otra IP', async () => {
    const c = await administradoraInscrita();
    await olvidarPaso(c.cuentaId);
    const codigo = codigoApp(c.secreto, 1);
    const uno = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    const ok = await verificar({ desafio: uno.desafio, codigo });
    expect(ok.estado).toBe(200);
    expect(ok.cabeceras['cache-control']).toContain('no-store');
    expect(ok.json?.codigosRestantes).toBeNull();
    const dos = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    const otraVez = await verificar({ desafio: dos.desafio, codigo });
    expect(otraVez.estado).toBe(401);
    // Ni un código de un paso anterior al aceptado.
    const anterior = await verificar({ desafio: dos.desafio, codigo: codigoApp(c.secreto, 0) });
    expect(anterior.estado).toBe(401);
    // El desafío ya usado no admite otro código válido.
    await olvidarPaso(c.cuentaId);
    const reuso = await verificar({ desafio: uno.desafio, codigo: codigoApp(c.secreto, -1) });
    expect(reuso.estado).toBe(401);
    expect(codigoDe(reuso)).toBe('sesion.desafio_invalido');
  });

  it('carrera: dos verificaciones simultáneas con el mismo código abren una sola sesión', async () => {
    const c = await administradoraInscrita();
    await olvidarPaso(c.cuentaId);
    const codigo = codigoApp(c.secreto, 1);
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    const mismo = await Promise.all([1, 2, 3].map(() => verificar({ desafio, codigo })));
    expect(mismo.filter((r) => r.estado === 200)).toHaveLength(1);
    // Con desafíos distintos (dos ladrones con la misma contraseña y el código visto) gana solo uno.
    await olvidarPaso(c.cuentaId);
    const d1 = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor').desafio;
    const d2 = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor').desafio;
    const otro = codigoApp(c.secreto, 1);
    const cruzadas = await Promise.all(
      [d1, d2].map((desafio) => verificar({ desafio, codigo: otro })),
    );
    expect(cruzadas.filter((r) => r.estado === 200)).toHaveLength(1);
  });

  it('el desafío de otra cuenta no sirve con el código de la mía', async () => {
    const victima = inject('entorno').hotelB;
    const atacante = await administradoraInscrita();
    await olvidarPaso(atacante.cuentaId);
    const ajeno = desafioDe(await entrarCon(victima.correo, victima.contrasena), 'segundo-factor');
    const r = await verificar({ desafio: ajeno.desafio, codigo: codigoApp(atacante.secreto, 1) });
    expect(r.estado).toBe(401);
    expect(r.refresh).toBeNull();
  });
});

describe('códigos de recuperación', () => {
  it('cada uno sirve una vez; se aceptan minúsculas, espacios y O/I/L confundidas', async () => {
    const c = await administradoraInscrita();
    const [primero = '', segundo = ''] = c.codigosRecuperacion;
    expect(primero).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/);
    const d1 = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor').desafio;
    const ok = await verificar({ desafio: d1, codigoRecuperacion: primero });
    expect(ok.estado).toBe(200);
    expect(ok.json?.codigosRestantes).toBe(9);
    const d2 = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor').desafio;
    expect((await verificar({ desafio: d2, codigoRecuperacion: primero })).estado).toBe(401);
    const escrito = ` ${segundo.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')} `;
    const normal = await verificar({ desafio: d2, codigoRecuperacion: escrito });
    expect(normal.estado).toBe(200);
    expect(normal.json?.codigosRestantes).toBe(8);
  });

  it('un código de recuperación de otra cuenta no abre la mía', async () => {
    const victima = await administradoraInscrita();
    const atacante = await administradoraInscrita();
    const { desafio } = desafioDe(
      await entrarCon(victima.usuario, victima.contrasena, ipNueva()),
      'segundo-factor',
    );
    const r = await verificar({ desafio, codigoRecuperacion: atacante.codigosRecuperacion[0] });
    expect(r.estado).toBe(401);
    expect(r.refresh).toBeNull();
  });
});

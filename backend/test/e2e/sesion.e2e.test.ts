import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CerrarSesion } from '../../src/modulos/identidad/aplicacion/cerrar-sesion';
import { IniciarSesion } from '../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { REPOSITORIO_PERFIL } from '../../src/modulos/identidad/aplicacion/puertos/perfil';
import { TOPE_INTENTOS_CORREO } from '../../src/modulos/identidad/dominio/tope-correo';
import { RenovarSesion } from '../../src/modulos/identidad/aplicacion/renovar-sesion';
import {
  armarSesiones,
  CONTRASENA,
  CORREO,
  EMPRESA,
  perfilEnMemoria,
  secretosDePrueba,
  SIN_SOPORTE,
} from '../unitarias/identidad/sesiones-en-memoria';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

const APP = 'http://localhost:5173';
const REFRESH = /__Host-gesthor_sesion=([A-Za-z0-9_-]{43});/;

describe('sesión por HTTP (e2e, ADR-0012)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  const abierta = async (firmar = true) => {
    const armado = armarSesiones();
    const d = { ...armado.dependencias, firmador: firmar ? armado.dependencias.firmador : null };
    app = await crearAppPrueba(
      null,
      configuracionPrueba,
      [],
      [
        { provide: IniciarSesion, useValue: new IniciarSesion(d) },
        {
          provide: RenovarSesion,
          useValue: new RenovarSesion(d.sesiones, d.firmador, secretosDePrueba),
        },
        { provide: CerrarSesion, useValue: new CerrarSesion(d.sesiones) },
        {
          provide: AutenticarAcceso,
          useValue: new AutenticarAcceso(d.firmador, d.sesiones, SIN_SOPORTE),
        },
        { provide: REPOSITORIO_PERFIL, useValue: perfilEnMemoria },
      ],
    );
    const api = request(servidor(app));
    const post = (ruta: string) =>
      api.post(`/api/v1/sesion${ruta}`).set('Origin', APP).set('X-Gesthor-Csrf', '1');
    return { api, post, armado };
  };
  const cookieDe = (r: request.Response): string => {
    const cabecera = ([] as string[]).concat(r.headers['set-cookie'] ?? []).join('\n');
    return REFRESH.exec(cabecera)?.[1] ?? '';
  };
  const conCookie = (refresh: string) => `__Host-gesthor_sesion=${refresh}`;
  const cuerpo = (r: { body: unknown }) =>
    r.body as { tokenAcceso?: string; venceEn?: string; codigo?: string };

  it('entrar da el token en el cuerpo y el refresh en una cookie __Host- blindada', async () => {
    const { post, armado } = await abierta();
    const r = await post('').send({ correo: CORREO, contrasena: CONTRASENA }).expect(200);
    expect(Object.keys(cuerpo(r)).sort()).toEqual(['estado', 'tokenAcceso', 'venceEn']);
    // Contra el reloj falso de la prueba, no el real: con Date.now() la prueba caducaba sola.
    expect(Date.parse(cuerpo(r).venceEn ?? '')).toBeGreaterThan(armado.reloj.ahora().getTime());
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(REFRESH);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(r.headers['cache-control']).toMatch(/no-store/);
  });

  it('con el token, /yo dice quién es; sin él o con uno falso, 401', async () => {
    const { api, post } = await abierta();
    const r = await post('').send({ correo: CORREO, contrasena: CONTRASENA });
    const yo = await api
      .get('/api/v1/sesion/yo')
      .set('Authorization', `Bearer ${cuerpo(r).tokenAcceso ?? ''}`)
      .expect(200);
    expect(yo.body).toEqual({
      nombre: 'Ana Gómez',
      correo: CORREO,
      empresaId: EMPRESA,
      dispositivo: null,
      conPin: false,
      operador: false,
    });
    await api.get('/api/v1/sesion/yo').expect(401);
    const falso = await api
      .get('/api/v1/sesion/yo')
      .set('Authorization', 'Bearer a.b.c')
      .expect(401);
    expect(cuerpo(falso).codigo).toBe('sesion.invalida');
  });

  it('renovar rota la cookie; cerrar la borra y revoca; después renovar da 401', async () => {
    const { post, api } = await abierta();
    const inicio = await post('').send({ correo: CORREO, contrasena: CONTRASENA });
    const renovada = await post('/renovar')
      .set('Cookie', conCookie(cookieDe(inicio)))
      .expect(200);
    const nueva = cookieDe(renovada);
    expect(nueva).not.toBe(cookieDe(inicio));
    await api.post('/api/v1/sesion/confirmar').expect(401);
    await api
      .post('/api/v1/sesion/confirmar')
      .set('Authorization', `Bearer ${cuerpo(renovada).tokenAcceso ?? ''}`)
      .expect(204);
    const otraPestana = await post('/renovar')
      .set('Cookie', conCookie(cookieDe(inicio)))
      .expect(409);
    expect(cuerpo(otraPestana).codigo).toBe('sesion.reintentar');
    const cierre = await post('/cerrar').set('Cookie', conCookie(nueva)).expect(204);
    expect(String(cierre.headers['set-cookie'])).toMatch(/__Host-gesthor_sesion=;/);
    const tarde = await post('/renovar').set('Cookie', conCookie(nueva)).expect(401);
    expect(String(tarde.headers['set-cookie'])).toMatch(/__Host-gesthor_sesion=;/);
    await api
      .get('/api/v1/sesion/yo')
      .set('Authorization', `Bearer ${cuerpo(renovada).tokenAcceso ?? ''}`)
      .expect(401);
  });

  it('sin el origen de la app o sin la cabecera anti-CSRF: 403, y no mira la cookie', async () => {
    const { api } = await abierta();
    const datos = { correo: CORREO, contrasena: CONTRASENA };
    await api.post('/api/v1/sesion').set('X-Gesthor-Csrf', '1').send(datos).expect(403);
    await api.post('/api/v1/sesion').set('Origin', APP).send(datos).expect(403);
    const ajeno = await api
      .post('/api/v1/sesion/renovar')
      .set('Origin', 'https://malo.example')
      .set('X-Gesthor-Csrf', '1')
      .expect(403);
    expect(cuerpo(ajeno).codigo).toBe('sesion.origen');
  });

  it('contraseña mala: 401 sin decir si el correo existe; al quinto, 429 con Retry-After', async () => {
    const { post } = await abierta();
    const mala = { correo: CORREO, contrasena: 'no es esta frase' };
    const primera = await post('').send(mala).expect(401);
    const inexistente = await post('')
      .send({ ...mala, correo: 'nadie@hotel.co' })
      .expect(401);
    expect(primera.body).toEqual(inexistente.body);
    for (let i = 0; i < 3; i++) await post('').send(mala).expect(401);
    const frenada = await post('').send(mala).expect(429);
    expect(frenada.headers['retry-after']).toBe('60');
    expect(cuerpo(frenada).codigo).toBe('sesion.bloqueada');
  });

  it('cuerpo inválido: 400 por campo, sin repetir lo que llegó', async () => {
    const { post } = await abierta();
    const r = await post('').send({ correo: 'ana', contrasena: '', sobra: 'x' }).expect(400);
    expect(JSON.stringify(r.body)).not.toContain('sobra');
  });

  it('sin llave de firma responde 503 y no deja cookie', async () => {
    const { post } = await abierta(false);
    const r = await post('').send({ correo: CORREO, contrasena: CONTRASENA }).expect(503);
    expect(r.headers['set-cookie']).toBeUndefined();
  });

  it('pasado el tope por correo responde 428 hasta que llega el reto resuelto', async () => {
    const { post, armado } = await abierta();
    armado.topes.mapa.set(CORREO, {
      intentos: TOPE_INTENTOS_CORREO,
      ultimoIntento: armado.reloj.ahora(),
    });
    const sinReto = await post('').send({ correo: CORREO, contrasena: CONTRASENA }).expect(428);
    expect(cuerpo(sinReto).codigo).toBe('sesion.verificacion_requerida');
    expect(sinReto.headers['set-cookie']).toBeUndefined();
    await post('')
      .send({ correo: CORREO, contrasena: CONTRASENA, verificacionHumana: 'humano' })
      .expect(200);
  });
});

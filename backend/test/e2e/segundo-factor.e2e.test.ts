import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { AbrirDesafio } from '../../src/modulos/identidad/aplicacion/abrir-desafio';
import { ActivarSegundoFactor } from '../../src/modulos/identidad/aplicacion/activar-segundo-factor';
import { IniciarSesion } from '../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { VerificarSegundoFactor } from '../../src/modulos/identidad/aplicacion/verificar-segundo-factor';
import { ALFABETO_RFC4648 } from '../../src/modulos/identidad/dominio/base32';
import { pasoDe } from '../../src/modulos/identidad/dominio/segundo-factor';
import { codigoTotp } from '../../src/modulos/identidad/infraestructura/totp-node';
import {
  armarSesiones,
  CONTRASENA,
  CORREO,
  CUENTA,
} from '../unitarias/identidad/sesiones-en-memoria';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

const APP = 'http://localhost:5173';
type Cuerpo = Record<string, unknown> & { codigo?: string; desafio?: string; secreto?: string };

function bytesDe(texto: string): Buffer {
  let bits = '';
  for (const c of texto) bits += ALFABETO_RFC4648.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

describe('verificación en dos pasos por HTTP (e2e, #62)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  const armar = async (conCifrador = true) => {
    const armado = armarSesiones();
    armado.exigen.add(CUENTA);
    const sf = {
      ...armado.segundoFactor,
      cifrador: conCifrador ? armado.segundoFactor.cifrador : null,
    };
    app = await crearAppPrueba(
      null,
      configuracionPrueba,
      [],
      [
        {
          provide: IniciarSesion,
          useValue: new IniciarSesion({ ...armado.dependencias, desafios: new AbrirDesafio(sf) }),
        },
        { provide: VerificarSegundoFactor, useValue: new VerificarSegundoFactor(sf) },
        { provide: ActivarSegundoFactor, useValue: new ActivarSegundoFactor(sf) },
      ],
    );
    const post = (ruta: string, cuerpo: object) =>
      request(servidor(app))
        .post(`/api/v1/sesion${ruta}`)
        .set('Origin', APP)
        .set('X-Gesthor-Csrf', '1')
        .send(cuerpo);
    const entrar = async () =>
      (await post('', { identificador: CORREO, contrasena: CONTRASENA }).expect(200))
        .body as Cuerpo;
    return { armado, post, entrar };
  };

  it('la contraseña sola no da token: da el desafío y el secreto; el primer código activa y entra', async () => {
    const { armado, post, entrar } = await armar();
    const inicio = await entrar();
    expect(inicio).toMatchObject({ estado: 'inscribir-segundo-factor' });
    expect(inicio).not.toHaveProperty('tokenAcceso');
    const codigo = codigoTotp(bytesDe(inicio.secreto ?? ''), pasoDe(armado.reloj.ahora()));
    const r = await post('/segundo-factor/activar', { desafio: inicio.desafio, codigo }).expect(
      200,
    );
    expect((r.body as { codigosRecuperacion: string[] }).codigosRecuperacion).toHaveLength(10);
    expect(String(r.headers['cache-control'])).toContain('no-store');
    expect(String(r.headers['set-cookie'])).toContain('__Host-gesthor_sesion=');

    armado.reloj.avanzar(30_000);
    const despues = await entrar();
    expect(despues).toMatchObject({ estado: 'segundo-factor' });
    expect(despues).not.toHaveProperty('secreto');
    const mal = await post('/segundo-factor', {
      desafio: despues.desafio,
      codigo: '000000',
    }).expect(401);
    expect((mal.body as Cuerpo).codigo).toBe('sesion.codigo_invalido');
    const recuperacion = (r.body as { codigosRecuperacion: string[] }).codigosRecuperacion[0];
    const ok = await post('/segundo-factor', {
      desafio: despues.desafio,
      codigoRecuperacion: recuperacion,
    }).expect(200);
    expect((ok.body as { codigosRestantes: number }).codigosRestantes).toBe(9);
  });

  it('rechaza cuerpos raros antes de tocar nada', async () => {
    const { post, entrar } = await armar();
    const { desafio } = await entrar();
    await post('/segundo-factor', { desafio, codigo: '123456', codigoRecuperacion: 'X' }).expect(
      400,
    );
    await post('/segundo-factor', { desafio }).expect(400);
    await post('/segundo-factor', { desafio: 'corto', codigo: '123456' }).expect(400);
    await post('/segundo-factor/activar', { desafio, codigo: '123456', extra: 1 }).expect(400);
  });

  it('un desafío que no existe responde 401 desafio_invalido', async () => {
    const { post } = await armar();
    const r = await post('/segundo-factor', { desafio: 'x'.repeat(43), codigo: '123456' }).expect(
      401,
    );
    expect((r.body as Cuerpo).codigo).toBe('sesion.desafio_invalido');
  });

  it('sin llave de cifrado responde 503 en vez de entrar sin código', async () => {
    const { post } = await armar(false);
    const r = await post('', { identificador: CORREO, contrasena: CONTRASENA }).expect(503);
    expect((r.body as Cuerpo).codigo).toBe('sesion.no_configurada');
    await post('/segundo-factor', { desafio: 'x'.repeat(43), codigo: '123456' }).expect(503);
  });
});

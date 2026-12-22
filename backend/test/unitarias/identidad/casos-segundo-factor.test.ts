import { describe, expect, it } from 'vitest';
import { AbrirDesafio } from '../../../src/modulos/identidad/aplicacion/abrir-desafio';
import { ActivarSegundoFactor } from '../../../src/modulos/identidad/aplicacion/activar-segundo-factor';
import { IniciarSesion } from '../../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { VerificarSegundoFactor } from '../../../src/modulos/identidad/aplicacion/verificar-segundo-factor';
import { ALFABETO_RFC4648 } from '../../../src/modulos/identidad/dominio/base32';
import { pasoDe } from '../../../src/modulos/identidad/dominio/segundo-factor';
import { codigoTotp } from '../../../src/modulos/identidad/infraestructura/totp-node';
import { armarSesiones, CONTRASENA, CORREO, CUENTA, EMPRESA } from './sesiones-en-memoria';

const solicitud = {
  identificador: CORREO,
  contrasena: CONTRASENA,
  empresaId: null,
  ip: '203.0.113.7',
  ipAproximada: '203.0.113.0/24',
  ipCliente: '203.0.113.7',
  verificacionHumana: null,
  agente: 'Prueba',
  dispositivo: null,
  refreshAnterior: null,
};
const red = { ip: '203.0.113.0/24', agente: 'Prueba', dispositivo: null };
const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');

/** Base32 → bytes, para que la prueba calcule el código como lo haría el teléfono. */
function bytesDe(texto: string): Buffer {
  let bits = '';
  for (const c of texto) bits += ALFABETO_RFC4648.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

/** Una dueña (#62): entra con contraseña, conecta la app y queda con su secreto. */
async function duenaInscrita() {
  const armado = armarSesiones();
  armado.exigen.add(CUENTA);
  const iniciar = new IniciarSesion(armado.dependencias);
  const verificar = new VerificarSegundoFactor(armado.segundoFactor);
  const activar = new ActivarSegundoFactor(armado.segundoFactor);
  const r = await iniciar.ejecutar(solicitud);
  if (!r.ok || r.valor.tipo !== 'inscribir-segundo-factor') throw new Error('sin inscripción');
  const secreto = bytesDe(r.valor.secreto);
  const ahora = () => codigoTotp(secreto, pasoDe(armado.reloj.ahora()));
  const activado = await activar.ejecutar({ desafio: r.valor.desafio, codigo: ahora(), ...red });
  if (!activado.ok) throw new Error(activado.error.codigo);
  const desafio = async () => {
    const otro = await iniciar.ejecutar(solicitud);
    if (!otro.ok || otro.valor.tipo !== 'segundo-factor') throw new Error('sin desafío');
    return otro.valor.desafio;
  };
  return {
    ...armado,
    iniciar,
    verificar,
    activar,
    secreto,
    ahora,
    activado: activado.valor,
    desafio,
  };
}

describe('inscribir la app (#62)', () => {
  it('a quien debe dar el código, la contraseña sola no abre sesión: da secreto, QR y desafío', async () => {
    const armado = armarSesiones();
    armado.exigen.add(CUENTA);
    const r = await new IniciarSesion(armado.dependencias).ejecutar(solicitud);
    if (!r.ok || r.valor.tipo !== 'inscribir-segundo-factor') throw new Error('sin inscripción');
    expect(r.valor.secreto).toMatch(/^[A-Z2-7]{32}$/);
    expect(r.valor.uri).toContain(`secret=${r.valor.secreto}`);
    expect(r.valor.uri).toContain(encodeURIComponent(`GesThor:${CORREO}`));
    expect(r.valor.desafio).toMatch(/^[\w-]{43}$/);
  });

  it('el primer código conecta la app, da 10 códigos y abre sesión con código', async () => {
    const { activado, dependencias } = await duenaInscrita();
    expect(activado.codigosRecuperacion).toHaveLength(10);
    expect(activado.codigosRecuperacion[0]).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
    const reclamos = await dependencias.firmador?.verificar(activado.acceso.token);
    expect(reclamos).toMatchObject({ cuentaId: CUENTA, empresaId: EMPRESA, metodo: 'otp' });
  });

  it('con un código equivocado no conecta, y a los 5 intentos el desafío ya no sirve', async () => {
    const armado = armarSesiones();
    armado.exigen.add(CUENTA);
    const r = await new IniciarSesion(armado.dependencias).ejecutar(solicitud);
    if (!r.ok || r.valor.tipo !== 'inscribir-segundo-factor') throw new Error('sin inscripción');
    const activar = new ActivarSegundoFactor(armado.segundoFactor);
    const { desafio } = r.valor;
    const intento = () => activar.ejecutar({ desafio, codigo: '000000', ...red });
    for (let i = 0; i < 5; i++) expect(codigo(await intento())).toBe('sesion.codigo_invalido');
    expect(codigo(await intento())).toBe('sesion.desafio_invalido');
    expect(armado.doble.factores.size).toBe(0);
  });

  it('sin llave de cifrado no deja entrar a quien debe dar el código', async () => {
    const armado = armarSesiones();
    armado.exigen.add(CUENTA);
    const sinLlave = new AbrirDesafio({ ...armado.segundoFactor, cifrador: null });
    const r = await new IniciarSesion({ ...armado.dependencias, desafios: sinLlave }).ejecutar(
      solicitud,
    );
    expect(codigo(r)).toBe('sesion.no_configurada');
  });
});

describe('entrar con código (#62)', () => {
  it('con la app conectada, la contraseña pide el código y el código abre sesión', async () => {
    const d = await duenaInscrita();
    d.reloj.avanzar(30_000);
    const r = await d.verificar.ejecutar({
      desafio: await d.desafio(),
      codigo: { tipo: 'app', codigo: d.ahora() },
      ...red,
    });
    if (!r.ok) throw new Error(r.error.codigo);
    expect((await d.dependencias.firmador?.verificar(r.valor.acceso.token))?.metodo).toBe('otp');
    expect(r.valor.codigosRestantes).toBeNull();
  });

  it('el mismo código no sirve dos veces, ni el del paso de la activación', async () => {
    const d = await duenaInscrita();
    const dar = async (c: string) =>
      d.verificar.ejecutar({
        desafio: await d.desafio(),
        codigo: { tipo: 'app', codigo: c },
        ...red,
      });
    expect(codigo(await dar(d.ahora()))).toBe('sesion.codigo_invalido');
    d.reloj.avanzar(30_000);
    const vale = d.ahora();
    expect(codigo(await dar(vale))).toBe('ok');
    expect(codigo(await dar(vale))).toBe('sesion.codigo_invalido');
  });

  it('el desafío es de un solo uso', async () => {
    const d = await duenaInscrita();
    d.reloj.avanzar(30_000);
    const desafio = await d.desafio();
    const dar = () =>
      d.verificar.ejecutar({ desafio, codigo: { tipo: 'app', codigo: d.ahora() }, ...red });
    expect(codigo(await dar())).toBe('ok');
    expect(codigo(await dar())).toBe('sesion.desafio_invalido');
  });

  it('al quinto código fallado frena la cuenta aunque cambie de desafío; un acierto lo olvida', async () => {
    const d = await duenaInscrita();
    const mal = async () =>
      d.verificar.ejecutar({
        desafio: await d.desafio(),
        codigo: { tipo: 'app', codigo: '000000' },
        ...red,
      });
    for (let i = 0; i < 4; i++) expect(codigo(await mal())).toBe('sesion.codigo_invalido');
    const frenado = await mal();
    expect(codigo(frenado)).toBe('sesion.bloqueada');
    expect(!frenado.ok && frenado.error.segundos).toBe(60);
    d.reloj.avanzar(61_000);
    const r = await d.verificar.ejecutar({
      desafio: await d.desafio(),
      codigo: { tipo: 'app', codigo: d.ahora() },
      ...red,
    });
    expect(codigo(r)).toBe('ok');
    expect(d.doble.factores.get(CUENTA)?.fallos).toBe(0);
  });

  it('un código de recuperación entra una sola vez y dice cuántos quedan', async () => {
    const d = await duenaInscrita();
    const [primero] = d.activado.codigosRecuperacion;
    const usar = async (texto: string) =>
      d.verificar.ejecutar({
        desafio: await d.desafio(),
        codigo: { tipo: 'recuperacion', codigo: texto },
        ...red,
      });
    const r = await usar(primero!.toLowerCase());
    expect(r.ok && r.valor.codigosRestantes).toBe(9);
    expect(codigo(await usar(primero!))).toBe('sesion.codigo_invalido');
    expect(codigo(await usar('nada'))).toBe('sesion.codigo_invalido');
  });
});

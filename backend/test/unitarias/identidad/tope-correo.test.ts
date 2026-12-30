import { describe, expect, it, vi } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { IniciarSesion } from '../../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { PurgarAcceso } from '../../../src/modulos/identidad/aplicacion/purgar-acceso';
import { OLVIDO_MS } from '../../../src/modulos/identidad/dominio/freno-acceso';
import {
  OLVIDO_TOPE_MS,
  pideVerificacion,
  sumarIntento,
  TOPE_INTENTOS_CORREO,
} from '../../../src/modulos/identidad/dominio/tope-correo';
import { armarSesiones, CONTRASENA, CORREO, RelojFalso } from './sesiones-en-memoria';

const ahora = new Date('2026-12-15T12:00:00Z');
const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');

describe('tope suave por correo (dominio)', () => {
  it('pide el reto solo pasado el tope', () => {
    expect(pideVerificacion(TOPE_INTENTOS_CORREO)).toBe(false);
    expect(pideVerificacion(TOPE_INTENTOS_CORREO + 1)).toBe(true);
  });

  it('suma, y olvida tras una hora sin intentos', () => {
    expect(sumarIntento(null, ahora)).toBe(1);
    const previo = { intentos: 7, ultimoIntento: ahora };
    expect(sumarIntento(previo, new Date(ahora.getTime() + OLVIDO_TOPE_MS))).toBe(8);
    expect(sumarIntento(previo, new Date(ahora.getTime() + OLVIDO_TOPE_MS + 1))).toBe(1);
    expect(sumarIntento({ intentos: 100_000, ultimoIntento: ahora }, ahora)).toBe(100_000);
  });
});

describe('IniciarSesion con el tope por correo', () => {
  /** Cada intento desde otra IP: el freno por pareja no salta, solo el tope por correo. */
  const intento = (i: number, cambios: Partial<Parameters<IniciarSesion['ejecutar']>[0]> = {}) => ({
    identificador: CORREO,
    contrasena: 'equivocada otra vez',
    empresaId: null,
    ip: `198.51.100.${i}`,
    ipAproximada: '198.51.100.0/24',
    ipCliente: `198.51.100.${i}`,
    verificacionHumana: null,
    agente: 'Prueba',
    dispositivo: null,
    refreshAnterior: null,
    ...cambios,
  });

  const pasarElTope = async (casos: IniciarSesion) => {
    for (let i = 0; i < TOPE_INTENTOS_CORREO; i++) {
      expect(codigo(await casos.ejecutar(intento(i)))).toBe('sesion.credenciales_invalidas');
    }
  };

  it('pasado el tope pide el reto antes de calcular el hash, aunque la contraseña sea la buena', async () => {
    const { dependencias, verificador } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    await pasarElTope(casos);
    const verificar = vi.spyOn(dependencias.hasheador, 'verificar');
    const r = await casos.ejecutar(intento(50, { contrasena: CONTRASENA }));
    expect(codigo(r)).toBe('sesion.verificacion_requerida');
    expect(verificar).not.toHaveBeenCalled();
    expect(verificador.llamadas.at(-1)).toEqual({
      token: null,
      ip: '198.51.100.50',
      accion: 'sesion',
    });
  });

  it('con el reto resuelto deja intentar y entra; un token inválido no', async () => {
    const { dependencias } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    await pasarElTope(casos);
    const falso = await casos.ejecutar(
      intento(51, { contrasena: CONTRASENA, verificacionHumana: 'bot' }),
    );
    expect(codigo(falso)).toBe('sesion.verificacion_requerida');
    const bueno = await casos.ejecutar(
      intento(52, { contrasena: CONTRASENA, verificacionHumana: 'humano' }),
    );
    expect(codigo(bueno)).toBe('ok');
  });

  it('entrar bien descuenta su intento: el uso normal nunca llega al tope', async () => {
    const { dependencias, topes } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    for (let i = 0; i < TOPE_INTENTOS_CORREO * 3; i++) {
      expect(codigo(await casos.ejecutar(intento(1, { contrasena: CONTRASENA })))).toBe('ok');
    }
    expect(topes.mapa.get(CORREO)?.intentos).toBe(1);
  });

  it('el freno por pareja va primero: bloqueado no cuenta para el tope ni llama a Turnstile', async () => {
    const { dependencias, verificador, topes } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    for (let i = 0; i < 6; i++) await casos.ejecutar(intento(1));
    expect(topes.mapa.get(CORREO)?.intentos).toBe(5);
    expect(verificador.llamadas).toHaveLength(0);
  });
});

describe('IniciarSesion sin Turnstile (producción sin secreto) y con Argon2 saturado', () => {
  const solicitud = (i: number) => ({
    identificador: CORREO,
    contrasena: CONTRASENA,
    empresaId: null,
    ip: `198.51.100.${i}`,
    ipAproximada: '198.51.100.0/24',
    ipCliente: `198.51.100.${i}`,
    verificacionHumana: null,
    agente: 'Prueba',
    dispositivo: null,
    refreshAnterior: null,
  });

  it('sin verificador no aplica el tope: un tercero no puede dejar fuera al dueño', async () => {
    const { dependencias, topes } = armarSesiones();
    const casos = new IniciarSesion({ ...dependencias, verificador: null });
    for (let i = 0; i < TOPE_INTENTOS_CORREO + 5; i++) {
      await casos.ejecutar({ ...solicitud(i), contrasena: 'equivocada otra vez' });
    }
    expect(codigo(await casos.ejecutar(solicitud(99)))).toBe('ok');
    expect(topes.mapa.size).toBe(0);
  });

  it('sin cupo de Argon2 responde 503 antes de contar el intento en el freno o el tope', async () => {
    const { dependencias, hasheador, frenos, topes } = armarSesiones();
    hasheador.lleno = true;
    await expect(new IniciarSesion(dependencias).ejecutar(solicitud(1))).rejects.toBeInstanceOf(
      ServicioSaturado,
    );
    expect(frenos.mapa.size).toBe(0);
    expect(topes.mapa.size).toBe(0);
  });
});

describe('PurgarAcceso', () => {
  it('pasa a cada tabla su ventana de olvido y devuelve el lote más lleno', async () => {
    const reloj = new RelojFalso(ahora);
    const purga = {
      frenos: vi.fn(() => Promise.resolve(3)),
      topes: vi.fn(() => Promise.resolve(10)),
      soportes: vi.fn(() => Promise.resolve(1)),
      sesiones: vi.fn(() => Promise.resolve(0)),
      desafios: vi.fn(() => Promise.resolve(4)),
    };
    expect(await new PurgarAcceso(purga, reloj, 10).ejecutar()).toBe(10);
    expect(purga.frenos).toHaveBeenCalledWith(new Date(ahora.getTime() - OLVIDO_MS), 10);
    expect(purga.topes).toHaveBeenCalledWith(new Date(ahora.getTime() - OLVIDO_TOPE_MS), 10);
    expect(purga.soportes).toHaveBeenCalledWith(10);
    expect(purga.soportes).toHaveBeenCalledBefore(purga.sesiones);
    expect(purga.sesiones).toHaveBeenCalledWith(10);
    expect(purga.desafios).toHaveBeenCalledWith(10);
  });
});

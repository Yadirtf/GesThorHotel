import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ServicioSaturado } from '../../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { EntrarConPin } from '../../../src/modulos/identidad/aplicacion/entrar-con-pin';
import { GestionarMiPin } from '../../../src/modulos/identidad/aplicacion/gestionar-mi-pin';
import { leerPinNuevo } from '../../../src/modulos/identidad/dominio/pin';
import { COOKIE, LUIS, PIN, pinesEnMemoria } from './pines-en-memoria';
import {
  CONTRASENA,
  CUENTA,
  EMPRESA,
  firmadorDePrueba,
  frenosEnMemoria,
  hasheadorFalso,
  RelojFalso,
  secretosDePrueba,
} from './sesiones-en-memoria';

const ctx = { cuentaId: CUENTA, empresaId: EMPRESA, sesionId: randomUUID() };
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);

function armar() {
  const reloj = new RelojFalso();
  const { repositorio, estado } = pinesEnMemoria(reloj);
  const hasheador = hasheadorFalso();
  const firmador = firmadorDePrueba(reloj);
  const entrar = new EntrarConPin({
    pines: repositorio,
    hasheador,
    firmador,
    secretos: secretosDePrueba,
    reloj,
  });
  const con = (pin: string, cambios: Partial<Parameters<typeof entrar.ejecutar>[0]> = {}) =>
    entrar.ejecutar({
      dispositivo: COOKIE,
      miembroId: LUIS,
      pin,
      refreshAnterior: null,
      ipAproximada: '203.0.113.0/24',
      agente: 'Prueba',
      ...cambios,
    });
  const mio = new GestionarMiPin(repositorio, hasheador, frenosEnMemoria(), reloj);
  return { reloj, estado, hasheador, firmador, entrar, con, mio };
}

let a: ReturnType<typeof armar>;
beforeEach(() => {
  a = armar();
});

describe('un PIN nuevo', () => {
  it('son seis cifras exactas y no de las que se prueban primero', () => {
    expect(leerPinNuevo('482915')).toEqual({ ok: true, valor: '482915' });
    for (const malo of ['48291', '4829150', '48 915', 'abcdef', '４８２９１５', '482915\n']) {
      expect(codigo(leerPinNuevo(malo)), malo).toBe('pin.invalido');
    }
    for (const obvio of [
      '000000',
      '777777',
      '123456',
      '012345',
      '567890',
      '654321',
      '098765',
      '121212',
    ]) {
      expect(codigo(leerPinNuevo(obvio)), obvio).toBe('pin.invalido');
    }
  });
});

describe('entrar con PIN', () => {
  it('abre la sesión con método pin y cierra la que tenía el navegador', async () => {
    const r = await a.con(PIN, { refreshAnterior: 'de-ana' });
    if (!r.ok) throw new Error(r.error.codigo);
    expect(a.estado.abiertas).toEqual([{ refresh: r.valor.refresh, anterior: 'de-ana' }]);
    expect(await a.firmador.verificar(r.valor.acceso.token)).toMatchObject({
      cuentaId: CUENTA,
      metodo: 'pin',
    });
    // Un acierto no gasta intentos.
    expect(a.estado.fallos).toBe(0);
  });

  it('el quinto fallo pide la contraseña, y desde ahí el PIN correcto tampoco entra', async () => {
    const codigos: (string | undefined)[] = [];
    for (let i = 0; i < 5; i += 1) codigos.push(codigo(await a.con('111222')));
    expect(codigos).toEqual([...Array<string>(4).fill('pin.incorrecto'), 'pin.bloqueado']);
    expect(codigo(await a.con(PIN))).toBe('pin.bloqueado');
  });

  it('alguien que no entra aquí responde igual que un PIN equivocado y cuesta lo mismo', async () => {
    const r = await a.con(PIN, { miembroId: randomUUID() });
    expect(codigo(r)).toBe('pin.incorrecto');
    expect(a.hasheador.ficticios).toBe(1);
  });

  it('a los 20 fallos el dispositivo descansa y dice cuánto falta', async () => {
    a.estado.fallosDispositivo = 20;
    const r = await a.con(PIN);
    expect(!r.ok && r.error).toMatchObject({ codigo: 'pin.dispositivo_bloqueado', segundos: 3600 });
  });

  it('sin la cookie, con una falsa o con el PIN cambiado a mitad de camino no abre nada', async () => {
    expect(codigo(await a.con(PIN, { dispositivo: null }))).toBe('pin.sin_dispositivo');
    expect(codigo(await a.con(PIN, { dispositivo: 'x' }))).toBe('pin.sin_dispositivo');
    a.hasheador.verificar = () => {
      a.estado.hash = 'h:otro';
      return Promise.resolve(true);
    };
    expect(codigo(await a.con(PIN))).toBe('pin.incorrecto');
    expect(a.estado.abiertas).toEqual([]);
  });

  it('sin cupo de cálculo responde reintentable y no gasta el intento de nadie', async () => {
    a.hasheador.lleno = true;
    await expect(a.con(PIN)).rejects.toBeInstanceOf(ServicioSaturado);
    expect(a.estado.fallos).toBe(0);
    await expect(a.mio.definir(ctx, '590318', 'no')).rejects.toBeInstanceOf(ServicioSaturado);
  });

  it('la lista de personas existe solo con la cookie de un dispositivo compartido', async () => {
    expect(await a.entrar.personas(null)).toBeNull();
    expect(await a.entrar.personas('x')).toBeNull();
    expect((await a.entrar.personas(COOKIE))?.personas).toEqual([
      { miembroId: LUIS, nombre: 'Luis Rojas' },
    ]);
  });
});

describe('mi PIN', () => {
  it('crearlo pide la contraseña y guarda solo su hash', async () => {
    a.estado.hash = null;
    expect(codigo(await a.mio.definir(ctx, '590318', 'otra frase'))).toBe(
      'pin.contrasena_invalida',
    );
    expect(a.estado.hash).toBeNull();
    expect(codigo(await a.mio.definir(ctx, '590318', CONTRASENA))).toBe('ok');
    expect(a.estado.hash).toBe('h:590318');
    expect(await a.mio.estado(ctx)).toEqual({ activo: true, disponible: true });
    await a.mio.quitar(ctx);
    expect(await a.mio.estado(ctx)).toEqual({ activo: false, disponible: true });
  });

  it('adivinar la contraseña desde una sesión abierta se frena al quinto intento', async () => {
    const codigos: (string | undefined)[] = [];
    for (let i = 0; i < 6; i += 1) codigos.push(codigo(await a.mio.definir(ctx, '590318', 'no')));
    expect(codigos.slice(3)).toEqual(['pin.contrasena_invalida', 'pin.espera', 'pin.espera']);
    expect(codigo(await a.mio.definir(ctx, '590318', CONTRASENA))).toBe('pin.espera');
  });

  it('quien entra con código no puede tener PIN, y uno inválido se dice antes de contar', async () => {
    a.estado.disponible = false;
    expect(codigo(await a.mio.definir(ctx, '590318', CONTRASENA))).toBe('pin.no_disponible');
    expect(codigo(await a.mio.definir(ctx, '123456', CONTRASENA))).toBe('pin.invalido');
  });
});

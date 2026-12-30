import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { erroresGestion } from '../../../src/modulos/identidad/aplicacion/errores-gestion';
import type { MiembroEnMemoria } from './gestion-en-memoria';
import { bytesDe, duena } from './gestion-armada';
import { CONTRASENA, CORREO, CUENTA, EMPRESA } from './sesiones-en-memoria';

const codigoDe = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');

describe('gestionar la verificación propia (#176)', () => {
  it('el estado dice si está activa, cuántos códigos quedan y si el rol la exige', async () => {
    const { gestionar, ctx } = await duena();
    expect(await gestionar.estado(ctx)).toMatchObject({
      activa: true,
      codigosRestantes: 10,
      exigida: true,
    });
  });

  it('con contraseña y código da 10 códigos nuevos y los anteriores dejan de servir', async () => {
    const { gestionar, ctx, conApp, recuperacion, armado } = await duena();
    const r = await gestionar.regenerarCodigos(ctx, conApp());
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor).toHaveLength(10);
    expect(r.valor[0]).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
    armado.reloj.avanzar(30_000);
    const viejo = { tipo: 'recuperacion' as const, codigo: recuperacion[0]! };
    const otra = await gestionar.regenerarCodigos(ctx, { contrasena: CONTRASENA, codigo: viejo });
    expect(codigoDe(otra)).toBe('cuenta.reautenticacion_invalida');
  });

  it('un código de recuperación también confirma, y se gasta', async () => {
    const { gestionar, ctx, recuperacion } = await duena();
    const cred = {
      contrasena: CONTRASENA,
      codigo: { tipo: 'recuperacion' as const, codigo: recuperacion[1]! },
    };
    expect(codigoDe(await gestionar.regenerarCodigos(ctx, cred))).toBe('ok');
  });

  it('contraseña equivocada, código mal escrito o repetido: el mismo error, sin decir cuál', async () => {
    const { gestionar, ctx, conApp } = await duena();
    expect(codigoDe(await gestionar.regenerarCodigos(ctx, conApp('otra')))).toBe(
      'cuenta.reautenticacion_invalida',
    );
    const mal = { contrasena: CONTRASENA, codigo: { tipo: 'app' as const, codigo: 'abc' } };
    expect(codigoDe(await gestionar.regenerarCodigos(ctx, mal))).toBe(
      'cuenta.reautenticacion_invalida',
    );
    const cred = conApp();
    expect(codigoDe(await gestionar.regenerarCodigos(ctx, cred))).toBe('ok');
    expect(codigoDe(await gestionar.regenerarCodigos(ctx, cred))).toBe(
      'cuenta.reautenticacion_invalida',
    );
  });

  it('cinco fallos cierran el freno de la cuenta: después ni la contraseña correcta pasa', async () => {
    const { gestionar, ctx, conApp, doble } = await duena();
    const fallos = [];
    for (let i = 0; i < 5; i++)
      fallos.push(codigoDe(await gestionar.regenerarCodigos(ctx, conApp('x'))));
    expect(fallos.at(-1)).toBe('cuenta.bloqueada');
    const r = await gestionar.regenerarCodigos(ctx, conApp());
    expect(r.ok ? 0 : r.error.segundos).toBeGreaterThan(0);
    expect(doble.eventos).toContain('identidad.segundo-factor-bloqueado');
  });

  it('sin llave de cifrado responde no configurada; sin factor, sin verificación', async () => {
    const sinLlave = await duena(undefined, false);
    expect(
      codigoDe(await sinLlave.gestionar.regenerarCodigos(sinLlave.ctx, sinLlave.conApp())),
    ).toBe('cuenta.no_configurada');
    const { gestionar, ctx, conApp } = await duena();
    const otro = { ...ctx, cuentaId: randomUUID() };
    expect(codigoDe(await gestionar.regenerarCodigos(otro, conApp()))).toBe(
      'cuenta.sin_verificacion',
    );
  });
});

describe('cambiar de celular (#176)', () => {
  it('el celular nuevo reemplaza al anterior con su primer código y cierra las demás sesiones', async () => {
    const { cambiar, ctx, conApp, app, armado, doble } = await duena();
    const fila = (sid: string) => ({
      sid,
      cuentaId: CUENTA,
      empresaId: EMPRESA,
      refresh: randomUUID(),
      metodo: 'otp' as const,
      dispositivo: null,
      revocada: false,
      rotacion: 0,
      anterior: null,
    });
    const otra = fila(randomUUID());
    armado.sesiones.filas.push(otra, fila(ctx.sesionId));
    const r = await cambiar.iniciar(ctx, conApp(), CORREO);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.uri).toContain(`secret=${r.valor.secreto}`);
    const nuevo = bytesDe(r.valor.secreto);
    expect(codigoDe(await cambiar.confirmar(ctx, r.valor.desafio, '000000'))).toBe(
      'cuenta.codigo_invalido',
    );
    expect(codigoDe(await cambiar.confirmar(ctx, r.valor.desafio, app(nuevo)))).toBe('ok');
    expect(otra.revocada).toBe(true);
    expect(armado.sesiones.filas.find((f) => f.sid === ctx.sesionId)?.revocada).toBe(false);
    expect(doble.eventos).toContain('identidad.segundo-factor-cambiado');
    expect(codigoDe(await cambiar.confirmar(ctx, r.valor.desafio, app(nuevo)))).toBe(
      'cuenta.cambio_vencido',
    );
  });

  it('sin reautenticar no da secreto; un desafío ajeno o vencido no sirve', async () => {
    const { cambiar, ctx, conApp, armado } = await duena();
    expect(codigoDe(await cambiar.iniciar(ctx, conApp('x'), CORREO))).toBe(
      'cuenta.reautenticacion_invalida',
    );
    const r = await cambiar.iniciar(ctx, conApp(), CORREO);
    if (!r.ok) throw new Error(r.error.codigo);
    const ajeno = { ...ctx, empresaId: randomUUID() };
    expect(codigoDe(await cambiar.confirmar(ajeno, r.valor.desafio, '123456'))).toBe(
      'cuenta.cambio_vencido',
    );
    armado.reloj.avanzar(16 * 60_000);
    expect(codigoDe(await cambiar.confirmar(ctx, r.valor.desafio, '123456'))).toBe(
      'cuenta.cambio_vencido',
    );
  });
});

describe('restablecer la verificación de un miembro (#176)', () => {
  const OBJETIVO = randomUUID();
  const armarMiembros = (esDueno = true) =>
    new Map<string, MiembroEnMemoria>([
      ['yo', { cuentaId: CUENTA, empresaId: EMPRESA, esDueno }],
      ['otro', { cuentaId: OBJETIVO, empresaId: EMPRESA, esDueno: false }],
    ]);

  it('cada regla responde con su error antes de tocar la verificación ajena', async () => {
    const { gestionar, ctx, conApp } = await duena(armarMiembros());
    const intento = (id: string) => gestionar.restablecer(ctx, id, conApp());
    expect(codigoDe(await intento('nadie'))).toBe('equipo.miembro_no_encontrado');
    expect(codigoDe(await intento('yo'))).toBe('equipo.a_si_mismo');
    expect(codigoDe(await intento('otro'))).toBe('equipo.sin_verificacion');
  });

  it('solo un dueño reautenticado lo logra, y nunca sobre una cuenta de otro hotel', async () => {
    const miembros = armarMiembros();
    const { gestionar, ctx, conApp, armado, doble } = await duena(miembros);
    armado.doble.factores.set(OBJETIVO, { ...armado.doble.factores.get(CUENTA)! });
    miembros.set('fuera', { cuentaId: OBJETIVO, empresaId: randomUUID(), esDueno: false });
    expect(codigoDe(await gestionar.restablecer(ctx, 'otro', conApp()))).toBe(
      'equipo.cuenta_compartida',
    );
    miembros.delete('fuera');
    expect(codigoDe(await gestionar.restablecer(ctx, 'otro', conApp('x')))).toBe(
      'cuenta.reautenticacion_invalida',
    );
    expect(codigoDe(await gestionar.restablecer(ctx, 'otro', conApp()))).toBe('ok');
    expect(armado.doble.factores.has(OBJETIVO)).toBe(false);
    expect(doble.eventos).toContain('identidad.segundo-factor-restablecido');
  });

  it('quien no es dueño no puede', async () => {
    const { gestionar, ctx, conApp } = await duena(armarMiembros(false));
    expect(codigoDe(await gestionar.restablecer(ctx, 'otro', conApp()))).toBe('equipo.sin_permiso');
  });
});

describe('mensaje de espera (#176)', () => {
  it('dice segundos bajo un minuto y minutos redondeados hacia arriba', () => {
    expect(erroresGestion.bloqueada(45).mensaje).toContain('45 segundos');
    expect(erroresGestion.bloqueada(61).mensaje).toContain('2 minutos');
  });
});

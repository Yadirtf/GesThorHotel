import { afterAll, describe, expect, it } from 'vitest';
import { apoyoGestion } from './apoyo-gestion';
import { RED, bytesDe, codigoDe } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo } from './apoyo-sesiones';

/** Gestionar la verificación (#176): estado, códigos nuevos y cambio de celular, sobre la base real. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const g = apoyoGestion(s);

const eventos = async (empresaId: string) =>
  (
    await s.admin.pool.query<{ tipo: string }>(
      `SELECT tipo FROM plataforma.outbox WHERE empresa_id = $1 AND tipo LIKE 'identidad.%' ORDER BY ocurrido_en`,
      [empresaId],
    )
  ).rows.map((e) => e.tipo);

describe('estado y códigos nuevos', () => {
  it('la dueña ve su verificación activa, exigida y con 10 códigos', async () => {
    const d = await g.duena();
    expect(await g.gestionar.estado(d.ctx)).toMatchObject({
      activa: true,
      codigosRestantes: 10,
      exigida: true,
    });
  });

  it('códigos nuevos con contraseña y código: los anteriores dejan de servir', async () => {
    const d = await g.duena();
    const viejo = d.activado.codigosRecuperacion[0]!;
    const r = await g.gestionar.regenerarCodigos(d.ctx, g.conApp(d.secreto));
    if (!r.ok) throw new Error(r.error.codigo);
    expect(new Set(r.valor).size).toBe(10);
    expect(r.valor).not.toContain(viejo);
    const conViejo = await s.verificar.ejecutar({
      desafio: await g.f.desafio(d.correo),
      codigo: { tipo: 'recuperacion', codigo: viejo },
      ...RED,
    });
    expect(codigo(conViejo)).toBe('sesion.codigo_invalido');
    const conNuevo = await s.verificar.ejecutar({
      desafio: await g.f.desafio(d.correo),
      codigo: { tipo: 'recuperacion', codigo: r.valor[0]! },
      ...RED,
    });
    expect(codigo(conNuevo)).toBe('ok');
    expect(await eventos(d.empresaId)).toContain('identidad.codigos-recuperacion-regenerados');
  });

  it('con un código de recuperación también se reautentica, y se gasta', async () => {
    const d = await g.duena();
    const rec = d.activado.codigosRecuperacion[1]!;
    const credenciales = {
      contrasena: 'una frase muy segura',
      codigo: { tipo: 'recuperacion', codigo: rec } as const,
    };
    expect((await g.gestionar.regenerarCodigos(d.ctx, credenciales)).ok).toBe(true);
    expect(codigo(await g.gestionar.regenerarCodigos(d.ctx, credenciales))).toBe(
      'cuenta.reautenticacion_invalida',
    );
  });

  it('el mismo código no sirve dos veces y la contraseña equivocada no dice cuál falló', async () => {
    const d = await g.duena();
    expect((await g.gestionar.regenerarCodigos(d.ctx, g.conApp(d.secreto))).ok).toBe(true);
    const repetido = await g.gestionar.regenerarCodigos(d.ctx, g.conApp(d.secreto));
    expect(codigo(repetido)).toBe('cuenta.reautenticacion_invalida');
    const malaContrasena = await g.gestionar.regenerarCodigos(
      d.ctx,
      g.conApp(d.secreto, 1, 'otra contraseña'),
    );
    expect(codigo(malaContrasena)).toBe('cuenta.reautenticacion_invalida');
  });

  it('cinco reautenticaciones fallidas frenan la cuenta, también para entrar', async () => {
    const d = await g.duena();
    const mal = { contrasena: 'equivocada', codigo: { tipo: 'app', codigo: '000000' } as const };
    for (let i = 0; i < 4; i++) {
      expect(codigo(await g.gestionar.regenerarCodigos(d.ctx, mal))).toBe(
        'cuenta.reautenticacion_invalida',
      );
    }
    expect(codigo(await g.gestionar.regenerarCodigos(d.ctx, mal))).toBe('cuenta.bloqueada');
    const entrar = await s.verificar.ejecutar({
      desafio: await g.f.desafio(d.correo),
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto) },
      ...RED,
    });
    expect(codigo(entrar)).toBe('sesion.bloqueada');
  });
});

describe('cambiar de celular', () => {
  it('la app anterior sirve hasta confirmar; luego solo la nueva, y se cierran las demás sesiones', async () => {
    const d = await g.duena();
    const otra = await s.verificar.ejecutar({
      desafio: await g.f.desafio(d.correo),
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto) },
      ...RED,
    });
    if (!otra.ok) throw new Error(otra.error.codigo);
    const iniciado = await g.cambiar.iniciar(d.ctx, g.conApp(d.secreto, 1), d.correo);
    if (!iniciado.ok) throw new Error(iniciado.error.codigo);
    const nuevo = bytesDe(iniciado.valor.secreto);
    const mal = await g.cambiar.confirmar(d.ctx, iniciado.valor.desafio, codigoDe(d.secreto));
    expect(codigo(mal)).toBe('cuenta.codigo_invalido');
    const ok = await g.cambiar.confirmar(d.ctx, iniciado.valor.desafio, codigoDe(nuevo));
    expect(ok.ok).toBe(true);
    expect(await s.autenticar.ejecutar(otra.valor.acceso.token)).toBeNull();
    expect(await s.autenticar.ejecutar(d.activado.acceso.token)).not.toBeNull();
    const conVieja = await s.verificar.ejecutar({
      desafio: await g.f.desafio(d.correo),
      codigo: { tipo: 'app', codigo: codigoDe(d.secreto, 1) },
      ...RED,
    });
    expect(codigo(conVieja)).toBe('sesion.codigo_invalido');
    expect(await eventos(d.empresaId)).toContain('identidad.segundo-factor-cambiado');
  });

  it('el desafío de cambio no sirve para entrar ni para activar, ni para otra cuenta', async () => {
    const d = await g.duena();
    const otra = await g.duena();
    const iniciado = await g.cambiar.iniciar(d.ctx, g.conApp(d.secreto), d.correo);
    if (!iniciado.ok) throw new Error(iniciado.error.codigo);
    const nuevo = bytesDe(iniciado.valor.secreto);
    const entrar = await s.verificar.ejecutar({
      desafio: iniciado.valor.desafio,
      codigo: { tipo: 'app', codigo: codigoDe(nuevo) },
      ...RED,
    });
    expect(codigo(entrar)).toBe('sesion.desafio_invalido');
    const activar = await s.activar.ejecutar({
      desafio: iniciado.valor.desafio,
      codigo: codigoDe(nuevo),
      ...RED,
    });
    expect(codigo(activar)).toBe('sesion.desafio_invalido');
    const ajeno = await g.cambiar.confirmar(otra.ctx, iniciado.valor.desafio, codigoDe(nuevo));
    expect(codigo(ajeno)).toBe('cuenta.cambio_vencido');
  });
});

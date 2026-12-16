import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { CambiarCelular } from '../../src/modulos/identidad/aplicacion/cambiar-celular';
import { GestionarSegundoFactor } from '../../src/modulos/identidad/aplicacion/gestionar-segundo-factor';
import { REPOSITORIO_PERFIL } from '../../src/modulos/identidad/aplicacion/puertos/perfil';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { bytesDe, duena } from '../unitarias/identidad/gestion-armada';
import type { MiembroEnMemoria } from '../unitarias/identidad/gestion-en-memoria';
import {
  CONTRASENA,
  CUENTA,
  EMPRESA,
  perfilEnMemoria,
} from '../unitarias/identidad/sesiones-en-memoria';
import { armarAutorizacion, MIEMBRO, ROSA } from './apoyo-autorizacion';

const OBJETIVO = randomUUID();
const codigo = (r: { body: unknown }) => (r.body as { codigo?: string }).codigo;

describe('gestionar la verificación por HTTP (e2e, #176)', () => {
  let cerrar: (() => Promise<void>) | undefined;
  afterEach(async () => cerrar?.());

  const armar = async () => {
    const miembros = new Map<string, MiembroEnMemoria>([
      [MIEMBRO, { cuentaId: CUENTA, empresaId: EMPRESA, esDueno: true }],
      [ROSA, { cuentaId: OBJETIVO, empresaId: EMPRESA, esDueno: false }],
    ]);
    const d = await duena(miembros);
    const a = await armarAutorizacion([], () => [
      { provide: GestionarSegundoFactor, useValue: d.gestionar },
      { provide: CambiarCelular, useValue: d.cambiar },
      { provide: REPOSITORIO_PERFIL, useValue: perfilEnMemoria },
    ]);
    cerrar = () => a.app.close();
    const cuerpo = (contrasena = CONTRASENA) => ({ contrasena, codigo: d.app() });
    return { ...a, d, cuerpo };
  };

  it('muestra el estado sin caché y genera códigos nuevos con contraseña y código', async () => {
    const { api, con, cuerpo } = await armar();
    const estado = await con(api.get('/api/v1/cuenta/segundo-factor')).expect(200);
    expect(estado.body).toMatchObject({ activa: true, codigosRestantes: 10, exigida: true });
    expect(String(estado.headers['cache-control'])).toContain('no-store');
    const r = await con(api.post('/api/v1/cuenta/segundo-factor/codigos')).send(cuerpo());
    expect(r.status).toBe(200);
    expect((r.body as { codigosRecuperacion: string[] }).codigosRecuperacion).toHaveLength(10);
  });

  it('una reautenticación fallida es 403 (nunca 401, que cerraría la sesión en la app)', async () => {
    const { api, con, cuerpo } = await armar();
    const r = await con(api.post('/api/v1/cuenta/segundo-factor/codigos')).send(cuerpo('otra'));
    expect(r.status).toBe(403);
    expect(codigo(r)).toBe('cuenta.reautenticacion_invalida');
  });

  it('acepta un código de recuperación y, tras cinco fallos, responde 429 con Retry-After', async () => {
    const { api, con, cuerpo, d } = await armar();
    const ruta = '/api/v1/cuenta/segundo-factor/codigos';
    const recuperacion = { contrasena: CONTRASENA, codigoRecuperacion: d.recuperacion[0] };
    expect((await con(api.post(ruta)).send(recuperacion)).status).toBe(200);
    for (let i = 0; i < 4; i++) await con(api.post(ruta)).send(cuerpo('x'));
    const r = await con(api.post(ruta)).send(cuerpo('x'));
    expect(r.status).toBe(429);
    expect(codigo(r)).toBe('cuenta.bloqueada');
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('el cuerpo exige contraseña y solo uno de los dos códigos', async () => {
    const { api, con } = await armar();
    const r = await con(api.post('/api/v1/cuenta/segundo-factor/codigos')).send({
      contrasena: CONTRASENA,
      codigo: '123456',
      codigoRecuperacion: 'AAAA-BBBB-CCCC-DDDD',
    });
    expect(r.status).toBe(400);
  });

  it('cambia de celular: da el secreto nuevo y lo confirma con su primer código', async () => {
    const { api, con, cuerpo, d } = await armar();
    const inicio = await con(api.post('/api/v1/cuenta/segundo-factor/cambio')).send(cuerpo());
    expect(inicio.status).toBe(200);
    const { desafio, secreto } = inicio.body as { desafio: string; secreto: string };
    const confirmar = (c: string) =>
      con(api.post('/api/v1/cuenta/segundo-factor/cambio/confirmar')).send({ desafio, codigo: c });
    expect((await confirmar('000000')).status).toBe(422);
    expect((await confirmar(d.app(bytesDe(secreto)))).status).toBe(204);
    expect((await confirmar(d.app(bytesDe(secreto)))).status).toBe(410);
  });

  it('un dueño restablece la verificación de otro miembro; sin el permiso, 403', async () => {
    const { api, con, cuerpo, d, darAccesos } = await armar();
    d.armado.doble.factores.set(OBJETIVO, { ...d.armado.doble.factores.get(CUENTA)! });
    const ruta = `/api/v1/equipo/${ROSA}/segundo-factor/restablecer`;
    darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'administrador' }] as never,
    });
    expect((await con(api.post(ruta), SEDE_1).send(cuerpo())).status).toBe(403);
    darAccesos({
      miembroId: MIEMBRO,
      esDueno: true,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }] as never,
    });
    const malo = await con(
      api.post('/api/v1/equipo/no-es-uuid/segundo-factor/restablecer'),
      SEDE_1,
    );
    expect(malo.status).toBe(400);
    expect((await con(api.post(ruta), SEDE_1).send(cuerpo())).status).toBe(204);
    expect(d.armado.doble.factores.has(OBJETIVO)).toBe(false);
  });
});

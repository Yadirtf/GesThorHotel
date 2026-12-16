import { describe, expect, it } from 'vitest';
import {
  activar,
  codigoApp,
  codigoMalo,
  cuentaNueva,
  desafioDe,
  desdeBase32,
  enBase,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';

/** Ataques a conectar la app (#62): la persona ve el secreto una vez y lo confirma con su primer código. */
const reclamos = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as Record<
    string,
    unknown
  >;

describe('inscripción real por HTTP', () => {
  it('administradora nueva: secreto y QR una vez, sin token; el primer código activa y da 10 códigos', async () => {
    const c = await cuentaNueva('administrador');
    const r = await entrarCon(c.usuario, c.contrasena);
    const paso = desafioDe(r, 'inscribir-segundo-factor');
    expect(r.refresh).toBeNull();
    expect(r.json?.tokenAcceso).toBeUndefined();
    expect(r.cabeceras['cache-control']).toContain('no-store');
    expect(paso.secreto).toMatch(/^[A-Z2-7]{32}$/);
    expect(paso.uri).toContain(`secret=${paso.secreto}`);
    expect(paso.uri).toMatch(/^otpauth:\/\/totp\/GesThor%3A/);
    const secreto = desdeBase32(paso.secreto ?? '');
    expect(secreto).toHaveLength(20);

    expect((await activar({ desafio: paso.desafio, codigo: codigoMalo(secreto) })).estado).toBe(
      401,
    );
    const ok = await activar({ desafio: paso.desafio, codigo: codigoApp(secreto) });
    expect(ok.estado).toBe(200);
    expect(ok.cabeceras['cache-control']).toContain('no-store');
    expect(ok.refresh).toBeTruthy();
    expect(reclamos(ok.json?.tokenAcceso as string).amr).toEqual(['otp']);
    const codigos = ok.json?.codigosRecuperacion as string[];
    expect(codigos).toHaveLength(10);
    expect(new Set(codigos).size).toBe(10);
    // En la base solo hay huellas: ni el secreto en claro ni los códigos.
    const [fila] = await enBase<{ secreto: Buffer; codigos: Buffer[] }>(
      `SELECT f.secreto_cifrado AS secreto, array_agg(c.hash) AS codigos
         FROM plataforma.segundos_factores f JOIN plataforma.codigos_recuperacion c USING (cuenta_id)
        WHERE f.cuenta_id = $1 GROUP BY f.secreto_cifrado`,
      [c.cuentaId],
    );
    expect(fila!.secreto.includes(secreto)).toBe(false);
    expect(fila!.codigos.some((h) => codigos.some((k) => h.toString().includes(k)))).toBe(false);

    // Activar otra vez con el mismo desafío no hace nada; al volver a entrar ya pide el código, no inscribir.
    const otraVez = await activar({ desafio: paso.desafio, codigo: codigoApp(secreto, 1) });
    expect(otraVez.estado).toBe(401);
    expect(otraVez.json?.codigosRecuperacion).toBeUndefined();
    desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
  });

  it('dos inscripciones a la vez (dos secretos): solo vale la última y el secreto viejo no abre nada', async () => {
    const c = await cuentaNueva('administrador');
    const a = desafioDe(await entrarCon(c.usuario, c.contrasena), 'inscribir-segundo-factor');
    const b = desafioDe(await entrarCon(c.usuario, c.contrasena), 'inscribir-segundo-factor');
    expect(a.secreto).not.toBe(b.secreto);
    const [sa, sb] = [desdeBase32(a.secreto ?? ''), desdeBase32(b.secreto ?? '')];
    const [ra, rb] = await Promise.all([
      activar({ desafio: a.desafio, codigo: codigoApp(sa) }),
      activar({ desafio: b.desafio, codigo: codigoApp(sb) }),
    ]);
    // Entrar de nuevo gasta el desafío anterior: un solo desafío vivo por cuenta.
    expect([ra.estado, rb.estado]).toEqual([401, 200]);
    const [perdedor, ganador] = [sa, sb];
    await olvidarPaso(c.cuentaId);
    const { desafio } = desafioDe(await entrarCon(c.usuario, c.contrasena), 'segundo-factor');
    expect((await verificar({ desafio, codigo: codigoApp(perdedor, 1) })).estado).toBe(401);
    expect((await verificar({ desafio, codigo: codigoApp(ganador, 1) })).estado).toBe(200);
  });

  it('el desafío de inscribir no sirve para verificar ni el de verificar para activar', async () => {
    const nueva = await cuentaNueva('administrador');
    const ins = desafioDe(
      await entrarCon(nueva.usuario, nueva.contrasena),
      'inscribir-segundo-factor',
    );
    const secreto = desdeBase32(ins.secreto ?? '');
    const cruzado = await verificar({ desafio: ins.desafio, codigo: codigoApp(secreto) });
    expect(cruzado.estado).toBe(401);
    expect(cruzado.json?.codigo).toBe('sesion.desafio_invalido');
    // Sigue sirviendo para lo suyo.
    expect((await activar({ desafio: ins.desafio, codigo: codigoApp(secreto) })).estado).toBe(200);
    await olvidarPaso(nueva.cuentaId);
    const ver = desafioDe(await entrarCon(nueva.usuario, nueva.contrasena), 'segundo-factor');
    const alReves = await activar({ desafio: ver.desafio, codigo: codigoApp(secreto, 1) });
    expect(alReves.estado).toBe(401);
    expect(alReves.json?.codigosRecuperacion).toBeUndefined();
  });

  it('el desafío de inscribir se agota en 5 intentos y luego no activa ni con el código bueno', async () => {
    const c = await cuentaNueva('administrador');
    const paso = desafioDe(await entrarCon(c.usuario, c.contrasena), 'inscribir-segundo-factor');
    const secreto = desdeBase32(paso.secreto ?? '');
    for (let i = 0; i < 5; i += 1) {
      expect(
        (await activar({ desafio: paso.desafio, codigo: codigoMalo(secreto, i) })).estado,
      ).toBe(401);
    }
    const tarde = await activar({ desafio: paso.desafio, codigo: codigoApp(secreto) });
    expect(tarde.estado).toBe(401);
    expect(tarde.json?.codigo).toBe('sesion.desafio_invalido');
  });

  it('un desafío vencido no sirve', async () => {
    const c = await cuentaNueva('administrador');
    const paso = desafioDe(await entrarCon(c.usuario, c.contrasena), 'inscribir-segundo-factor');
    await enBase(
      `UPDATE plataforma.desafios_acceso SET creado_en = now() - interval '10 minutes',
              vence_en = now() - interval '1 second' WHERE cuenta_id = $1`,
      [c.cuentaId],
    );
    const r = await activar({
      desafio: paso.desafio,
      codigo: codigoApp(desdeBase32(paso.secreto ?? '')),
    });
    expect(r.estado).toBe(401);
  });
});

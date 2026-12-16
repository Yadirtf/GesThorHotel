import { describe, expect, it } from 'vitest';
import {
  administradoraConSesion,
  conToken,
  credencialesApp,
  credencialesDueno,
  entrarConCodigo,
  RUTA_CAMBIO,
  RUTA_CONFIRMAR,
  sigueViva,
} from './apoyo-gestion-segundo-factor';
import {
  activar,
  codigoApp,
  codigoMalo,
  cuentaNueva,
  desafioDe,
  desdeBase32,
  entrarCon,
  verificar,
} from './apoyo-segundo-factor';
import { entrarComo } from './cliente';

/** Ataques a cambiar de celular (#176): el desafío es de quien lo pidió, de su empresa y de tipo reinscribir. */
interface Cambio {
  desafio: string;
  secreto: Buffer;
}
async function iniciar(token: string, credenciales: object): Promise<Cambio> {
  const r = await conToken(token, 'POST', RUTA_CAMBIO, credenciales);
  if (r.estado !== 200) throw new Error(`No se pudo iniciar el cambio: ${r.estado} ${r.texto}`);
  expect(r.cabeceras['cache-control']).toContain('no-store');
  return { desafio: r.json?.desafio as string, secreto: desdeBase32(r.json?.secreto as string) };
}
const confirmar = (token: string, desafio: string, codigo: string) =>
  conToken(token, 'POST', RUTA_CONFIRMAR, { desafio, codigo });

describe('desafíos que no son del cambio propio', () => {
  it('el cambio de otra cuenta del mismo hotel no se confirma, ni con su código', async () => {
    const victima = await administradoraConSesion();
    const atacante = await administradoraConSesion();
    const ajeno = await iniciar(victima.sesion.token, credencialesApp(victima.cuenta));
    const r = await confirmar(atacante.sesion.token, ajeno.desafio, codigoApp(ajeno.secreto));
    expect(r.estado).toBe(410);
    // Su dueña legítima todavía puede confirmarlo: el ataque no lo gastó ni lo aplicó a otra cuenta.
    const suyo = await confirmar(victima.sesion.token, ajeno.desafio, codigoApp(ajeno.secreto));
    expect(suyo.estado).toBe(204);
  });

  it('el cambio de la dueña de otra empresa no se confirma desde el hotel A', async () => {
    const { token } = await entrarComo('hotelB');
    const ajeno = await iniciar(token, await credencialesDueno('hotelB'));
    const atacante = await administradoraConSesion();
    const r = await confirmar(atacante.sesion.token, ajeno.desafio, codigoApp(ajeno.secreto));
    expect(r.estado).toBe(410);
  });

  it('un desafío de entrar (verificar) o de inscribir no sirve como cambio', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const propio = desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'segundo-factor');
    const conVerificar = await confirmar(
      sesion.token,
      propio.desafio,
      codigoApp(cuenta.secreto, 1),
    );
    expect(conVerificar.estado).toBe(410);
    const nueva = await cuentaNueva('administrador');
    const insc = desafioDe(
      await entrarCon(nueva.usuario, nueva.contrasena),
      'inscribir-segundo-factor',
    );
    const secreto = desdeBase32(insc.secreto ?? '');
    const conInscribir = await confirmar(sesion.token, insc.desafio, codigoApp(secreto));
    expect(conInscribir.estado).toBe(410);
    // Ninguno se gastó: siguen sirviendo para lo suyo.
    expect(
      (await verificar({ desafio: propio.desafio, codigo: codigoApp(cuenta.secreto, 1) })).estado,
    ).toBe(200);
  });
});

describe('el desafío del cambio fuera de su ruta', () => {
  it('no sirve para entrar (verificar) ni para activar: no abre sesión ni cambia la app', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cambio = await iniciar(sesion.token, credencialesApp(cuenta));
    const r1 = await verificar({ desafio: cambio.desafio, codigo: codigoApp(cuenta.secreto, 1) });
    expect(r1.estado).toBe(401);
    expect(r1.refresh).toBeNull();
    const r2 = await activar({ desafio: cambio.desafio, codigo: codigoApp(cambio.secreto) });
    expect(r2.estado).toBe(401);
    expect(r2.refresh).toBeNull();
    // Ni se gastó: su dueña todavía lo confirma.
    expect((await confirmar(sesion.token, cambio.desafio, codigoApp(cambio.secreto))).estado).toBe(
      204,
    );
  });
});

describe('el primer código del celular nuevo', () => {
  it('5 intentos por desafío: después ni el correcto lo confirma (410) y la app anterior sigue', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cambio = await iniciar(sesion.token, credencialesApp(cuenta));
    // El código de la app anterior no confirma el celular nuevo.
    const conViejo = await confirmar(sesion.token, cambio.desafio, codigoApp(cuenta.secreto, 1));
    expect(conViejo.estado).toBe(422);
    for (let i = 0; i < 4; i += 1) {
      const r = await confirmar(sesion.token, cambio.desafio, codigoMalo(cambio.secreto, 40 + i));
      expect(r.estado).toBe(422);
    }
    expect((await confirmar(sesion.token, cambio.desafio, codigoApp(cambio.secreto))).estado).toBe(
      410,
    );
    // La app anterior sigue sirviendo para entrar: el cambio no se aplicó.
    expect((await entrarConCodigo(cuenta)).token).toBeTruthy();
  });

  it('carrera: confirmar dos veces en paralelo aplica el cambio una sola vez', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const cambio = await iniciar(sesion.token, credencialesApp(cuenta));
    const codigo = codigoApp(cambio.secreto);
    const r = await Promise.all(
      [1, 2, 3].map(() => confirmar(sesion.token, cambio.desafio, codigo)),
    );
    expect(r.filter((x) => x.estado === 204)).toHaveLength(1);
    expect(r.every((x) => [204, 410].includes(x.estado))).toBe(true);
  });

  it('confirmado: la app anterior deja de servir, la nueva sí y se cierran las demás sesiones', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const otra = await entrarConCodigo(cuenta);
    const cambio = await iniciar(sesion.token, credencialesApp(cuenta));
    // Iniciar no cierra nada todavía.
    expect((await conToken(otra.token, 'GET', '/api/v1/sesion/yo')).estado).toBe(200);
    const ok = await confirmar(sesion.token, cambio.desafio, codigoApp(cambio.secreto));
    expect(ok.estado).toBe(204);
    expect(await sigueViva(otra)).toEqual({ token: 401, refresh: 401 });
    expect(await sigueViva(sesion)).toEqual({ token: 200, refresh: 200 });
    // Reusar el desafío ya confirmado no vuelve a aplicar nada.
    expect(
      (await confirmar(sesion.token, cambio.desafio, codigoApp(cambio.secreto, 1))).estado,
    ).toBe(410);
    const d = desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'segundo-factor');
    expect(
      (await verificar({ desafio: d.desafio, codigo: codigoApp(cuenta.secreto, 1) })).estado,
    ).toBe(401);
    expect(
      (await verificar({ desafio: d.desafio, codigo: codigoApp(cambio.secreto, 1) })).estado,
    ).toBe(200);
    // Los códigos de recuperación se conservan.
    const d2 = desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'segundo-factor');
    const rec = await verificar({
      desafio: d2.desafio,
      codigoRecuperacion: cuenta.codigosRecuperacion[0],
    });
    expect(rec.estado).toBe(200);
  });

  it('iniciar un segundo cambio invalida el primero', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const primero = await iniciar(sesion.token, credencialesApp(cuenta, 1));
    const segundo = await iniciar(sesion.token, {
      contrasena: cuenta.contrasena,
      codigoRecuperacion: cuenta.codigosRecuperacion[3],
    });
    expect(
      (await confirmar(sesion.token, primero.desafio, codigoApp(primero.secreto))).estado,
    ).toBe(410);
    expect(
      (await confirmar(sesion.token, segundo.desafio, codigoApp(segundo.secreto))).estado,
    ).toBe(204);
  });
});

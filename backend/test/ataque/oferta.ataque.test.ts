import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { deDispositivo, entrarCon, marcado, renovar, sidDe, yo } from './apoyo-dispositivos';
import { consultar, limpio } from './apoyo-habitaciones';
import {
  BORRADOR,
  CONSOLA,
  dejarBorrador,
  enviar,
  fotoOfertas,
  nombrar,
  operador,
  plan,
  PUBLICACIONES,
  quitarOperadores,
  revisionActual,
  sedeA,
} from './apoyo-oferta';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { conCookie, deLaApp, usarIpsDesde } from './cliente';

/** Quién llega a la consola de planes y precios (#219): solo la cuenta nombrada, con código y en su propio equipo. */
const { hotelA, hotelB } = inject('entorno');
const ROL_NUEVO = hotelA.administrador;

usarIpsDesde(12);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await quitarOperadores();
});
afterAll(async () => {
  await quitarOperadores();
  await limpiarPines();
});

/** Las tres rutas con cuerpos en regla: si la puerta falla, el cambio entra y la foto lo delata. */
async function rechazado(
  token: string | null,
  estado: number,
  codigo?: string,
  extra: Record<string, string> = {},
) {
  const antes = await fotoOfertas();
  const revision = await revisionActual();
  for (const [metodo, ruta, cuerpo] of [
    ['GET', CONSOLA],
    ['HEAD', CONSOLA],
    ['PUT', BORRADOR, { revision, planes: [plan()], sueltos: [] }],
    ['POST', PUBLICACIONES, { revision }],
    // La puerta va antes que la validación: no dice qué forma espera.
    ['PUT', BORRADOR, { nada: 1 }],
    ['POST', PUBLICACIONES, { revision: 'x' }],
  ] as const) {
    const r = await enviar(token, metodo, ruta, cuerpo, { ...sedeA(), ...extra });
    limpio(r, estado, `${metodo} ${ruta}`);
    expect(r.texto).not.toMatch(/planes|precioHabitacion|campos/);
    if (codigo && metodo !== 'HEAD') expect(r.json?.codigo).toBe(codigo);
  }
  expect(await fotoOfertas()).toEqual(antes);
}
const SOLO_OPERADOR = 'consola.solo_operador';

describe('quien no es operador', () => {
  it('sin sesión, con token inventado o solo con la cookie: 401', async () => {
    const { refresh } = await operador(hotelB.administrador);
    await rechazado(null, 401);
    await rechazado('a.b.c', 401);
    await rechazado(null, 401, undefined, { ...conCookie(refresh), ...deLaApp() });
    await quitarOperadores();
  });

  it('recepción, administrador y dueño de un hotel: 403, y el perfil no los da por operadores', async () => {
    for (const persona of [hotelA.recepcion, hotelA.administrador, hotelA, hotelB]) {
      const { token } = await entrarCon(persona);
      await rechazado(token, 403, SOLO_OPERADOR);
      expect((await yo(token)).json?.operador).toBe(false);
    }
  });

  it('el token de un hotel con el sid o la cuenta de la operadora no vale', async () => {
    const buena = await operador(ROL_NUEVO);
    const { token } = await entrarCon(hotelA);
    const [cabeza, cuerpo, firma] = token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    for (const cambio of [
      { sid: sidDe(buena.token) },
      { sub: buena.cuentaId, sid: sidDe(buena.token) },
    ]) {
      const malo = Buffer.from(JSON.stringify({ ...reclamos, ...cambio })).toString('base64url');
      await rechazado(`${cabeza}.${malo}.${firma}`, 401);
      const ninguno = Buffer.from('{"alg":"none"}').toString('base64url');
      await rechazado(`${ninguno}.${malo}.`, 401);
    }
    await quitarOperadores();
  });
});

describe('la operadora fuera de su puerta', () => {
  it('en un dispositivo compartido no entra, ni renovando sin la cookie del dispositivo', async () => {
    await nombrar(ROL_NUEVO);
    const caja = await marcado((await entrarCon(hotelA)).token);
    const enCaja = await entrarCon(ROL_NUEVO, deDispositivo(caja.cookie));
    await rechazado(enCaja.token, 403, SOLO_OPERADOR);
    expect((await yo(enCaja.token)).json).toMatchObject({
      operador: false,
      dispositivo: caja.nombre,
    });
    const r = await renovar(enCaja.refresh);
    if (r.estado === 200) await rechazado(r.json?.tokenAcceso as string, 403, SOLO_OPERADOR);
    else expect(r.estado).toBe(401);
    // La misma persona en su equipo sí: el rechazo era por el dispositivo.
    const propia = await entrarCon(ROL_NUEVO);
    expect((await enviar(propia.token, 'GET', CONSOLA)).estado).toBe(200);
    await quitarOperadores();
  });

  it('una sesión de PIN pide la contraseña, aunque la cuenta esté nombrada', async () => {
    const caja = await marcado((await entrarCon(hotelA)).token);
    const luis = await personaConPin();
    const { token } = await abrirConPin(caja.cookie, luis);
    await rechazado(token, 403, 'cuenta.requiere_contrasena');
    await consultar(
      `INSERT INTO plataforma.segundos_factores (cuenta_id, secreto_cifrado, llave, activado_en, ultimo_paso)
       SELECT $1, secreto_cifrado, llave, now(), 0 FROM plataforma.segundos_factores LIMIT 1`,
      [luis.cuentaId],
    );
    await nombrar(luis);
    // Con el factor ya puesto, ni la de PIN ni la de contraseña sola siguen vivas: hay que entrar con código.
    await rechazado(token, 401);
    await rechazado(luis.sesion.token, 401);
    await quitarOperadores();
    await consultar('DELETE FROM plataforma.segundos_factores WHERE cuenta_id = $1', [
      luis.cuentaId,
    ]);
  });
});

describe('quien dejó de ser operadora, con el token todavía vigente', () => {
  it('al quitar su fila pierde la consola en la siguiente petición', async () => {
    const { token } = await operador(ROL_NUEVO);
    await dejarBorrador(token);
    expect((await yo(token)).json?.operador).toBe(true);
    await quitarOperadores();
    await rechazado(token, 403, SOLO_OPERADOR);
    expect((await yo(token)).json?.operador).toBe(false);
  });

  it('al quitar su segundo factor también, y volver a conectarlo no le devuelve el cargo', async () => {
    const { token, refresh, cuentaId } = await operador(ROL_NUEVO);
    const [factor] = await consultar<{ fila: object }>(
      'SELECT to_jsonb(f) AS fila FROM plataforma.segundos_factores f WHERE cuenta_id = $1',
      [cuentaId],
    );
    await consultar('DELETE FROM plataforma.segundos_factores WHERE cuenta_id = $1', [cuentaId]);
    try {
      await rechazado(token, 403, SOLO_OPERADOR);
    } finally {
      await consultar(
        `INSERT INTO plataforma.segundos_factores
         SELECT * FROM jsonb_populate_record(NULL::plataforma.segundos_factores, $1::jsonb)`,
        [JSON.stringify(factor!.fila)],
      );
    }
    await rechazado(token, 403, SOLO_OPERADOR);
    const r = await renovar(refresh);
    expect(r.estado).toBe(200);
    await rechazado(r.json?.tokenAcceso as string, 403, SOLO_OPERADOR);
  });

  it('con la sesión cerrada, 401', async () => {
    const { token, refresh } = await operador(ROL_NUEVO);
    const r = await enviar(token, 'POST', '/api/v1/sesion/cerrar', undefined, {
      ...conCookie(refresh),
      ...deLaApp(),
    });
    expect(r.estado, r.texto).toBeLessThan(300);
    await rechazado(token, 401);
  });
});

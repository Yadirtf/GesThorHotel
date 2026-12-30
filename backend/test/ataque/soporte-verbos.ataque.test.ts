import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sidDe } from './apoyo-dispositivos';
import { consultar, FUGA } from './apoyo-habitaciones';
import { limpiarSoporte, type Operador, persona, SOPORTE, visita } from './apoyo-soporte';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Otros verbos, cabeceras que los cambian y rutas públicas, con el token de soporte (#118, ADR-0044). */
const { hotelA, origen } = inject('entorno');
let op: Operador;
let token: string;

usarIpsDesde(64_800);
beforeAll(async () => {
  op = await persona();
  ({ token } = await visita(op, hotelA));
});
afterAll(() => limpiarSoporte(op ? [op] : []));

const con = (metodo: string, ruta: string, cuerpo?: unknown, extra: Record<string, string> = {}) =>
  pedir(metodo, `/api/v1/${ruta}`, {
    cuerpo,
    desde: ipNueva(),
    cabeceras: {
      ...{ Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
      ...extra,
    },
  });
const foto = () =>
  consultar(
    `SELECT id::text AS fila FROM plataforma.outbox WHERE empresa_id = ANY($1)
      UNION ALL SELECT to_jsonb(s)::text FROM sedes s WHERE empresa_id = ANY($1) ORDER BY 1`,
    [[hotelA.empresaId, op.hotel.empresaId]],
  );
async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
const cerrada = (r: Respuesta, muestra: string) =>
  expect([r.estado, r.json?.codigo], `${muestra}: ${r.texto}`).toEqual([
    403,
    'soporte.no_permitido',
  ]);

describe('verbos', () => {
  it('HEAD sigue la misma lista que GET y nunca trae cuerpo', async () => {
    for (const [ruta, estado] of [
      ['sedes', 200],
      ['habitaciones', 200],
      ['equipo', 403],
      ['auditoria', 403],
      ['cartera', 403],
      ['sesion/yo', 403],
      [`huespedes/${randomUUID()}`, 403],
      ['consola/hoteles', 403],
    ] as const) {
      const r = await con('HEAD', ruta);
      expect([r.estado, r.texto], ruta).toEqual([estado, '']);
    }
  });

  it('OPTIONS no ejecuta nada y no abre la puerta a otro origen', async () => {
    const pedido = { 'Access-Control-Request-Method': 'POST' };
    for (const Origin of ['https://malo.test', 'null', `${origen}.malo.test`]) {
      const r = await con('OPTIONS', 'consola/soporte', undefined, { ...pedido, Origin });
      expect(r.cabeceras['access-control-allow-origin'], Origin).toBeUndefined();
      const leida = await con('GET', 'sedes', undefined, { Origin });
      expect(leida.cabeceras['access-control-allow-origin'], Origin).toBeUndefined();
    }
  });

  it('cambiar el verbo por cabecera, por consulta o por el cuerpo no escribe', () =>
    sinCambios(async () => {
      const sede = { sedeId: randomUUID(), nombre: 'Colada', municipioCodigo: '05001' };
      for (const nombre of ['X-HTTP-Method-Override', 'X-HTTP-Method', 'X-Method-Override']) {
        cerrada(await con('POST', 'sedes', sede, { [nombre]: 'GET' }), nombre);
        const r = await con('GET', 'sedes', sede, { [nombre]: 'POST' });
        expect(r.estado, nombre).toBe(200);
      }
      expect((await con('GET', 'sedes?_method=POST', sede)).estado).toBeLessThan(500);
      cerrada(await con('POST', 'sedes?_method=GET', sede), '_method');
      for (const verbo of ['PUT', 'PATCH', 'DELETE', 'PROPFIND'])
        expect([403, 404, 405], verbo).toContain((await con(verbo, 'sedes', sede)).estado);
    }));

  it('escribir la ruta de otra forma no se salta la lista', async () => {
    for (const ruta of [
      ...['equipo/', 'EQUIPO', '%65quipo', '../v1/equipo', './equipo', 'sedes/../equipo'],
      ...['equipo?ruta=sedes', 'equipo;sedes', 'sedes%2f..%2fequipo'],
    ]) {
      const r = await con('GET', ruta);
      expect([400, 403, 404], `${ruta}: ${r.texto}`).toContain(r.estado);
      expect(r.texto, ruta).not.toMatch(FUGA);
    }
  });
});

describe('rutas públicas', () => {
  it('responden como a cualquiera: el token no agrega nada ni cambia de sesión', () =>
    sinCambios(async () => {
      const oferta = await con('GET', 'oferta');
      const deNadie = await pedir('GET', '/api/v1/oferta', { desde: ipNueva() });
      expect([oferta.estado, oferta.json]).toEqual([deNadie.estado, deNadie.json]);
      // Renovar solo mira la cookie: con el token de soporte, que no trae una, no hay nada que renovar.
      for (const cookie of [undefined, `__Host-gesthor_sesion=${token}`]) {
        const extra = { ...deLaApp(), ...(cookie ? { Cookie: cookie } : {}) };
        const r = await con('POST', 'sesion/renovar', undefined, extra);
        expect([r.estado, r.refresh], r.texto).toEqual([401, null]);
        expect(r.texto).not.toContain('tokenAcceso');
      }
      // Cerrar sin la cookie del operador no cierra la suya, ni el acceso.
      expect((await con('POST', 'sesion/cerrar', undefined, deLaApp())).estado).toBeLessThan(500);
      const [sesion] = await consultar<{ viva: boolean }>(
        'SELECT revocada_en IS NULL AS viva FROM plataforma.sesiones WHERE id = $1',
        [sidDe(op.token)],
      );
      expect(sesion?.viva).toBe(true);
      expect((await con('GET', 'sedes')).estado).toBe(200);
      for (const [ruta, cuerpo] of [
        ['invitaciones/consultar', { token: token.slice(0, 43) }],
        ['invitaciones/aceptar', { token: token.slice(0, 43), nombre: 'X', contrasena: 'x' }],
        ['sesion/pin', { miembroId: randomUUID(), pin: '482913' }],
        ['empresas/registro', {}],
      ] as const) {
        const r = await con('POST', ruta, cuerpo, deLaApp());
        expect(r.estado, `${ruta}: ${r.texto}`).toBeGreaterThanOrEqual(400);
        expect(r.estado, `${ruta}: ${r.texto}`).toBeLessThan(500);
      }
    }));

  it('las de los Workers y las de la consola siguen cerradas', async () => {
    for (const [metodo, ruta] of [
      ['POST', SOPORTE.replace('/api/v1/', '')],
      ['POST', 'consola/soporte/cierre'],
      ['GET', 'consola/hoteles'],
      ['POST', 'sesion/confirmar'],
    ] as const)
      cerrada(await con(metodo, ruta, metodo === 'POST' ? {} : undefined), ruta);
  });
});

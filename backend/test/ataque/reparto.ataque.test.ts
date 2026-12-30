import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import { TABLERO } from './apoyo-estados';
import {
  cambio,
  dar,
  espera,
  MIAS,
  marcarTarea,
  misTareas,
  persona,
  REPARTO,
  repartir,
  rutaTarea,
  sinRepartir,
} from './apoyo-reparto';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién abre qué en el reparto de la limpieza (#89): rol por ruta, y hasta dónde llega una camarera. */
const { hotelA, hotelB } = inject('entorno');
let tipo: TipoSembrado;
let rosa: Empleado;
let llaves: Empleado;

usarIpsDesde(152);
beforeAll(async () => {
  await restaurarHoteles();
  tipo = await tipoCon(await como('dueno'), 3);
  rosa = await persona('camarera');
  llaves = await persona('ama-de-llaves');
  await dar(llaves.llamar, tipo.ids[0]!, rosa.miembroId);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('rol por ruta', () => {
  it('reparten dueño, administrador y ama de llaves; tareas propias, ama de llaves y camarera', async () => {
    const quienes = {
      dueno: await como('dueno'),
      administrador: await como('administrador'),
      recepcion: await como('recepcion'),
      'ama-de-llaves': llaves.llamar,
      camarera: rosa.llamar,
      mantenimiento: (await persona('mantenimiento')).llamar,
      contador: (await persona('contador')).llamar,
    };
    const matriz: Record<string, number[]> = {};
    // Un cuerpo vacío: 400 dice que pasó la guarda; 403, que no.
    await sinRepartir(async () => {
      for (const [rol, llamar] of Object.entries(quienes)) {
        const rs = [
          await llamar('GET', REPARTO),
          await llamar('PUT', REPARTO, {}),
          await llamar('GET', MIAS),
          await llamar('PUT', rutaTarea(tipo.ids[0]!), {}),
        ];
        matriz[rol] = rs.map((r) => r.estado);
      }
    });
    expect(matriz).toEqual({
      // El dueño tiene todos los permisos: ve sus tareas, siempre vacías.
      dueno: [200, 400, 200, 400],
      administrador: [200, 400, 403, 403],
      recepcion: [403, 403, 403, 403],
      'ama-de-llaves': [200, 400, 200, 400],
      camarera: [403, 403, 200, 400],
      mantenimiento: [403, 403, 403, 403],
      contador: [403, 403, 403, 403],
    });
    expect(await misTareas(quienes.dueno)).toEqual([]);
    espera(await marcarTarea(quienes.dueno, tipo.ids[0]!), 404, 'limpieza.tarea_no_encontrada');
  });

  it('una camarera recibe 403 en todo el contrato salvo lo suyo y su propia cuenta', async () => {
    const { paths } = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, Record<string, { security?: unknown }>>;
    };
    const abiertas: string[] = [];
    await sinRepartir(async () => {
      for (const [plantilla, metodos] of Object.entries(paths))
        for (const metodo of Object.keys(metodos)) {
          if (metodos[metodo]?.security === undefined) continue;
          const ruta = plantilla.replace(/\{\w+\}/g, tipo.ids[1]!);
          const llamar = conToken(rosa.token, hotelA.sedeId);
          const r = await llamar(metodo.toUpperCase(), ruta);
          if (r.estado !== 403) abiertas.push(`${metodo} ${plantilla.replace('/api/v1/', '')}`);
        }
    });
    expect(abiertas.sort()).toEqual([
      'delete cuenta/pin',
      'get cuenta/pin',
      'get cuenta/segundo-factor',
      'get limpieza/mis-tareas',
      'get mi-acceso',
      'get sesion/yo',
      'post cuenta/segundo-factor/cambio',
      'post cuenta/segundo-factor/cambio/confirmar',
      'post cuenta/segundo-factor/codigos',
      'post sesion/confirmar',
      'put cuenta/pin',
      'put limpieza/mis-tareas/{habitacionId}/estado',
    ]);
  });

  it('disfrazar el método, la ruta o la consulta no abre el tablero ni el reparto', async () => {
    const cabeceras = {
      Authorization: `Bearer ${rosa.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      'X-HTTP-Method-Override': 'GET',
      'X-Original-URL': MIAS,
      'X-Rewrite-URL': MIAS,
    };
    for (const [metodo, ruta] of [
      ['HEAD', REPARTO],
      ['GET', `${REPARTO}/`],
      ['GET', REPARTO.toUpperCase().replace('/API/V1', '/api/v1')],
      ['GET', `${MIAS}/../reparto`],
      ['GET', `${MIAS}/%2e%2e/reparto`],
      ['GET', `${MIAS}/..%2freparto`],
      ['GET', `${TABLERO}?permiso=limpieza.propias`],
      ['PUT', `/api/v1/habitaciones/${tipo.ids[0]}/estado?_method=GET`],
    ] as const) {
      const cuerpo = metodo === 'PUT' ? { estado: 'limpia', estadoVisto: 'sucia' } : undefined;
      const r = await pedir(metodo, ruta, { cabeceras, cuerpo, desde: ipNueva() });
      expect([403, 404], `${metodo} ${ruta}`).toContain(r.estado);
    }
  });
});

describe('sin sesión válida o en otra sede', () => {
  it('sin token, roto, sin firma o con otra firma: 401 en las cuatro rutas', async () => {
    const [cabeza, carga, firma] = rosa.token.split('.') as [string, string, string];
    const datos = JSON.parse(Buffer.from(carga, 'base64url').toString()) as object;
    const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const falsos = [
      null,
      'x',
      `${cabeza}.${b64({ ...datos, empresaId: hotelB.empresaId })}.${firma}`,
      `${b64({ alg: 'none', typ: 'JWT' })}.${carga}.`,
      `${cabeza}.${carga}.${Buffer.alloc(32).toString('base64url')}`,
    ];
    await sinRepartir(async () => {
      for (const token of falsos)
        for (const [metodo, ruta] of [
          ['GET', REPARTO],
          ['PUT', REPARTO],
          ['GET', MIAS],
          ['PUT', rutaTarea(tipo.ids[0]!)],
        ] as const) {
          const r = await pedir(metodo, ruta, {
            cabeceras: {
              'X-Gesthor-Sede': hotelA.sedeId,
              ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
            },
            desde: ipNueva(),
          });
          espera(r, 401, undefined, `${metodo} ${ruta} ${token?.slice(0, 10)}`);
        }
    });
  });

  it('con la sede de otro hotel, otra propia sin rol o ninguna: 403 y nada escrito', async () => {
    await sinRepartir(async () => {
      for (const sede of [hotelB.sedeId, hotelA.sedeSinRol, '', 'x', `${hotelA.sedeId},x`]) {
        const [r, l] = [conToken(rosa.token, sede), conToken(llaves.token, sede)];
        for (const intento of [
          await r('GET', MIAS),
          await marcarTarea(r, tipo.ids[0]!),
          await l('GET', REPARTO),
          await repartir(l, [cambio(tipo.ids[1]!, rosa.miembroId)]),
        ]) {
          expect([400, 403], sede).toContain(intento.estado);
          expect(intento.texto).not.toMatch(/"tareas"|"habitaciones"/);
        }
      }
    });
  });

  it('sin rastro de la respuesta en cachés compartidas y con las cabeceras de siempre', async () => {
    for (const r of [await rosa.llamar('GET', MIAS), await llaves.llamar('GET', REPARTO)]) {
      expect(r.cabeceras['cache-control']).toBe('private, no-cache');
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    }
    const ajeno = await pedir('GET', MIAS, {
      cabeceras: { Authorization: `Bearer ${await tokenDe('dueno')}`, Origin: 'https://malo.test' },
      desde: ipNueva(),
    });
    expect(ajeno.cabeceras['access-control-allow-origin']).not.toBe('https://malo.test');
    expect(ajeno.cabeceras['access-control-allow-origin']).not.toBe('*');
  });
});

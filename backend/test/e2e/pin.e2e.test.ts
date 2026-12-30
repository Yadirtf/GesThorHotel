import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generarOpenApi } from '../../src/arranque/generar-openapi';
import type { MetodoAcceso } from '../../src/modulos/identidad/dominio/acceso';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { EntrarConPin } from '../../src/modulos/identidad/aplicacion/entrar-con-pin';
import { GestionarMiPin } from '../../src/modulos/identidad/aplicacion/gestionar-mi-pin';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { COOKIE, LUIS, PIN, pinesEnMemoria } from '../unitarias/identidad/pines-en-memoria';
import {
  CONTRASENA,
  CUENTA,
  EMPRESA,
  firmadorDePrueba,
  frenosEnMemoria,
  hasheadorFalso,
  RelojFalso,
  secretosDePrueba,
} from '../unitarias/identidad/sesiones-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

const RUTA = '/api/v1/sesion/pin';
const deLaApp = { Origin: 'http://localhost:5173', 'X-Gesthor-Csrf': '1' };
const cookie = { Cookie: `__Host-gesthor_dispositivo=${COOKIE}` };
/** Lo único que acepta una sesión de PIN. Agregar una ruta aquí es una decisión de seguridad (ADR-0012). */
const CON_PIN = [
  'autorizacion-datos',
  'calendario',
  'disponibilidad',
  'grupos/ID',
  'habitaciones/estados',
  'limpieza/mis-tareas',
  'limpieza/reparto',
  'mi-acceso',
  'politicas',
  'post huespedes',
  'post huespedes/busquedas',
  'post reservas',
  'post reservas/ID/cancelacion',
  'post reservas/ID/folio/consumos',
  'post reservas/con-llegada',
  'post sesion/confirmar',
  'put habitaciones/ID/estado',
  'put limpieza/mis-tareas/ID/estado',
  'put limpieza/reparto',
  'put reservas/ID/estadia',
  'put reservas/ID/habitacion',
  'put reservas/ID/llegada',
  'put reservas/ID/llegada/firma',
  'put reservas/ID/salida',
  'reservas',
  'reservas/ID',
  'reservas/ID/cambio',
  'reservas/ID/cancelacion',
  'reservas/ID/folio',
  'reservas/ID/habitacion',
  'reservas/ID/llegada',
  'reservas/ID/llegada/hoja',
  'reservas/con-llegada',
  'reservas/numero/ID',
  'sesion/yo',
];

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Las que piden sesión, del contrato: una ruta nueva entra sola en la prueba. */
async function rutasConSesion(): Promise<[Metodo, string][]> {
  const { paths } = JSON.parse(await generarOpenApi()) as {
    paths: Record<string, Record<Metodo, { security?: unknown }>>;
  };
  return Object.entries(paths).flatMap(([ruta, metodos]) =>
    (Object.keys(metodos) as Metodo[])
      .filter((metodo) => metodos[metodo].security !== undefined)
      .map((metodo): [Metodo, string] => [
        metodo,
        ruta.replace('/api/v1/', '').replace(/\{\w+\}/g, LUIS),
      ]),
  );
}

describe('entrar con PIN por HTTP (e2e, #66)', () => {
  let app: INestApplication;
  let a: Awaited<ReturnType<typeof armarAutorizacion>>;
  let pines: ReturnType<typeof pinesEnMemoria>;
  let sesion: { metodo: MetodoAcceso; sedeDispositivo: string | null };
  beforeEach(async () => {
    const reloj = new RelojFalso(new Date());
    pines = pinesEnMemoria(reloj);
    sesion = { metodo: 'pin', sedeDispositivo: SEDE_1 };
    const hasheador = hasheadorFalso();
    const comunes = { pines: pines.repositorio, hasheador, reloj };
    const entrar = new EntrarConPin({
      ...comunes,
      firmador: firmadorDePrueba(reloj),
      secretos: secretosDePrueba,
    });
    const ids = { cuentaId: CUENTA, empresaId: EMPRESA, sesionId: LUIS };
    a = await armarAutorizacion([], () => [
      { provide: EntrarConPin, useValue: entrar },
      {
        provide: GestionarMiPin,
        useValue: new GestionarMiPin(pines.repositorio, hasheador, frenosEnMemoria(), reloj),
      },
      {
        provide: AutenticarAcceso,
        useValue: {
          ejecutar: () => Promise.resolve({ ...ids, dispositivo: 'Recepción', ...sesion }),
        },
      },
    ]);
    app = a.app;
    a.darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [
        { sedeId: SEDE_1, nombre: 'Centro', rol: 'recepcion' },
        { sedeId: SEDE_2, nombre: 'Playa', rol: 'recepcion' },
      ],
    });
  });
  afterEach(async () => app.close());

  it('con la cookie dice quiénes son; sin ella, que no es compartido', async () => {
    const r = await a.api.get(`${RUTA}/personas`).set(cookie).expect(200);
    expect(r.headers['cache-control']).toMatch(/no-store/);
    expect(r.body).toEqual({
      compartido: {
        dispositivo: 'Recepción',
        sede: 'Centro',
        personas: [{ miembroId: LUIS, nombre: 'Luis Rojas' }],
      },
    });
    const sin = await a.api.get(`${RUTA}/personas`).expect(200);
    expect(sin.body).toEqual({ compartido: null });
  });

  it('el PIN correcto abre la sesión con la cookie de siempre; los errores dicen su código', async () => {
    const entrar = (pin: string, cabeceras: Partial<typeof cookie> = cookie) =>
      a.api.post(RUTA).set(deLaApp).set(cabeceras).send({ miembroId: LUIS, pin });
    const r = await entrar(PIN).expect(200);
    expect(Object.keys(r.body as object).sort()).toEqual(['tokenAcceso', 'venceEn']);
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly.*Secure.*SameSite=Strict/);
    expect((await entrar('111222').expect(401)).body).toMatchObject({ codigo: 'pin.incorrecto' });
    expect((await entrar(PIN, {}).expect(409)).body).toMatchObject({
      codigo: 'pin.sin_dispositivo',
    });
    await entrar('12').expect(400);
    await a.api.post(RUTA).set(cookie).send({ miembroId: LUIS, pin: PIN }).expect(403);
    pines.estado.bloqueado = true;
    expect((await entrar(PIN).expect(403)).body).toMatchObject({ codigo: 'pin.bloqueado' });
    pines.estado.fallosDispositivo = 20;
    expect((await entrar(PIN).expect(429)).headers['retry-after']).toBe('3600');
  });

  it('una sesión de PIN solo llega a su lista: todo lo demás pide la contraseña', async () => {
    const rutas = await rutasConSesion();
    expect(rutas.length).toBeGreaterThan(40);
    const abiertas = new Set<string>();
    for (const [metodo, ruta] of rutas) {
      const r = await a.con(a.api[metodo](`/api/v1/${ruta}`), SEDE_1).set(deLaApp);
      const codigo = (r.body as { codigo?: string }).codigo;
      if (r.status !== 403 || codigo !== 'cuenta.requiere_contrasena') {
        const nombre = ruta.replaceAll(LUIS, 'ID');
        abiertas.add(metodo === 'get' ? nombre : `${metodo} ${nombre}`);
      }
    }
    expect([...abiertas].sort()).toEqual(CON_PIN);
  });

  it('solo en la sede del dispositivo, aunque trabaje en otra', async () => {
    const mio = await a.con(a.api.get('/api/v1/mi-acceso')).expect(200);
    expect((mio.body as { sedes: { sedeId: string }[] }).sedes.map((s) => s.sedeId)).toEqual([
      SEDE_1,
    ]);
    const otra = await a.con(a.api.get('/api/v1/politicas'), SEDE_2).expect(403);
    expect(otra.body).toMatchObject({ codigo: 'acceso.denegado' });
  });

  it('mi PIN: con contraseña se crea y se quita; los errores van en su campo', async () => {
    sesion = { metodo: 'pwd', sedeDispositivo: null };
    const definir = (pin: string, contrasena: string) =>
      a.con(a.api.put('/api/v1/cuenta/pin')).send({ pin, contrasena });
    await definir('590318', CONTRASENA).expect(204);
    expect(pines.estado.hash).toBe('h:590318');
    expect((await definir('123456', CONTRASENA).expect(400)).body).toMatchObject({
      codigo: 'pin.invalido',
      campos: { pin: expect.any(String) as string },
    });
    expect((await definir('590318', 'otra').expect(403)).body).toMatchObject({
      campos: { contrasena: 'La contraseña no coincide' },
    });
    await a.con(a.api.delete('/api/v1/cuenta/pin')).expect(204);
    const r = await a.con(a.api.get('/api/v1/cuenta/pin')).expect(200);
    expect(r.body).toEqual({ activo: false, disponible: true });
  });
});

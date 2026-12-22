import { Controller, Get, HttpCode, type INestApplication, Post } from '@nestjs/common';
import { ApplicationConfig } from '@nestjs/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AccesoDePeticion } from '../../src/compartido/dominio/acceso';
import {
  AccesoActual,
  Requiere,
  SoloSesion,
} from '../../src/compartido/presentacion/seguridad/autorizacion.decorador';
import { Publica } from '../../src/compartido/presentacion/seguridad/con-sesion.decorador';
import {
  PermitidoEnSoloLectura,
  RequiereModulo,
} from '../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';
import { REPOSITORIO_DERECHOS } from '../../src/modulos/suscripciones/aplicacion/puertos/derechos';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { derechosEnMemoria, otorgar } from '../unitarias/suscripciones/derechos-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Rutas de un módulo opcional como las tendrá lavandería (#23). */
@RequiereModulo('lavanderia')
@Controller({ path: 'lavanderia', version: '1' })
class LavanderiaDePrueba {
  @Requiere('equipo.ver')
  @Get()
  ver(@AccesoActual() acceso: AccesoDePeticion) {
    return { soloLectura: acceso.soloLectura, sedes: acceso.sedes.map((s) => s.sedeId) };
  }

  @Requiere('equipo.ver')
  @Post()
  crear() {
    return { creada: true };
  }

  @Requiere('equipo.ver')
  @PermitidoEnSoloLectura()
  @HttpCode(200)
  @Post('exportar')
  exportar(@AccesoActual() acceso: AccesoDePeticion) {
    return { soloLectura: acceso.soloLectura };
  }
}

/** Errores de quien programa: un módulo en rutas sin sede. Deben quedar cerradas. */
@RequiereModulo('lavanderia')
@Controller({ path: 'mal-armada', version: '1' })
class MalArmada {
  @Publica()
  @Get('publica')
  publica() {
    return { secreto: true };
  }

  @SoloSesion()
  @Get('sesion')
  sesion() {
    return { secreto: true };
  }
}

let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const derechos = derechosEnMemoria(() => new Date());
beforeAll(async () => {
  a = await armarAutorizacion([LavanderiaDePrueba, MalArmada], () => [
    { provide: REPOSITORIO_DERECHOS, useValue: derechos.repositorio },
  ]);
  app = a.app;
});
afterAll(() => app.close());

const rol = 'dueno' as const;
beforeEach(() => {
  derechos.movimientos.length = 0;
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [
      { sedeId: SEDE_1, nombre: 'Centro', rol },
      { sedeId: SEDE_2, nombre: 'Playa', rol },
    ],
  });
});
const encendido = (sedeId: string) =>
  derechos.movimientos.push({ ...otorgar('lavanderia', '2020-01-01', null), sedeId });
const vencido = (sedeId: string) =>
  derechos.movimientos.push({ ...otorgar('lavanderia', '2020-01-01', '2020-02-01'), sedeId });
const codigo = (r: { body: unknown }) => (r.body as { codigo?: string }).codigo;
const ver = () => a.con(a.api.get('/api/v1/lavanderia'), SEDE_1);
const crear = () => a.con(a.api.post('/api/v1/lavanderia'), SEDE_1);
const exportar = () => a.con(a.api.post('/api/v1/lavanderia/exportar'), SEDE_1);

describe('guarda de módulos', () => {
  it('sin contratar: ni leer ni escribir, aunque otra sede lo tenga', async () => {
    encendido(SEDE_2);
    for (const pedir of [ver, crear, exportar]) {
      expect(codigo(await pedir().expect(403))).toBe('modulo.no_contratado');
    }
  });

  it('encendido: todo pasa, y las sedes sin el módulo no entran en el alcance', async () => {
    encendido(SEDE_1);
    const r = await ver().expect(200);
    expect(r.body).toEqual({ soloLectura: false, sedes: [SEDE_1] });
    await crear().expect(201);
  });

  it('apagado: lee y exporta en solo lectura, pero no cambia nada', async () => {
    vencido(SEDE_1);
    encendido(SEDE_2);
    expect((await ver().expect(200)).body).toEqual({ soloLectura: true, sedes: [SEDE_1, SEDE_2] });
    await a.con(a.api.head('/api/v1/lavanderia'), SEDE_1).expect(200);
    expect((await exportar().expect(200)).body).toEqual({ soloLectura: true });
    expect(codigo(await crear().expect(403))).toBe('modulo.solo_lectura');
  });

  it('primero la sesión y el permiso: sin token 401 y sin rol 403, sin contar nada del módulo', async () => {
    await a.api.get('/api/v1/lavanderia').expect(401);
    a.darAccesos({
      miembroId: MIEMBRO,
      esDueno: false,
      sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'recepcion' }],
    });
    expect(codigo(await ver().expect(403))).toBe('acceso.denegado');
  });

  it('una ruta de módulo pública o de solo sesión queda cerrada', async () => {
    encendido(SEDE_1);
    await a.api.get('/api/v1/mal-armada/publica').expect(403);
    await a.con(a.api.get('/api/v1/mal-armada/sesion'), SEDE_1).expect(403);
  });

  it('las rutas del núcleo no consultan derechos', async () => {
    const antes = derechos.lecturas();
    await a.con(a.api.get('/api/v1/equipo'), SEDE_1).expect(200);
    expect(derechos.lecturas()).toBe(antes);
  });

  it('las guardas globales corren en orden: sesión, permiso y módulo', () => {
    const configuracion = app.get(ApplicationConfig);
    const orden = [
      ...configuracion.getGlobalGuards(),
      ...configuracion.getGlobalRequestGuards().map((g) => g.instance),
    ].map((guarda) => guarda.constructor.name);
    expect(orden).toEqual([
      'LimitadorPorRedGuard',
      'AutenticacionGuard',
      'AutorizacionGuard',
      'ModulosGuard',
    ]);
  });
});

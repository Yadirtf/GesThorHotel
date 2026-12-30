import type { ExecutionContext, Type } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { AccesoDePeticion } from '../../../src/compartido/dominio/acceso';
import type * as Permisos from '../../../src/compartido/dominio/permisos';
import { ExcepcionPublica } from '../../../src/compartido/presentacion/filtros/excepcion-publica';
import {
  Requiere,
  SoloSesion,
} from '../../../src/compartido/presentacion/seguridad/autorizacion.decorador';
import { RequiereModulo } from '../../../src/compartido/presentacion/seguridad/requiere-modulo.decorador';
import { SoloBorde } from '../../../src/compartido/presentacion/seguridad/solo-borde.decorador';
import { ConsultarDerechos } from '../../../src/modulos/suscripciones/aplicacion/consultar-derechos';
import type { MovimientoDeSede } from '../../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos';
import { ModulosGuard } from '../../../src/modulos/suscripciones/presentacion/modulos.guard';
import { IDS } from '../../integracion/rls/conexion-como-app';
import { derechosEnMemoria, dia, otorgar } from './derechos-en-memoria';

// Hoy todos los permisos son del núcleo: aquí uno pertenece a un módulo opcional, como los que vendrán.
vi.mock('../../../src/compartido/dominio/permisos', async (original) => {
  const real = await original<typeof Permisos>();
  return {
    ...real,
    MODULO_DE_PERMISO: { ...real.MODULO_DE_PERMISO, 'sedes.gestionar': 'servicios' },
  };
});

class Rutas {
  @Requiere('sedes.gestionar')
  delPermiso() {}

  @Requiere('sedes.gestionar')
  @RequiereModulo('lavanderia')
  deAmbos() {}

  @Requiere('equipo.ver')
  @RequiereModulo('mantenimiento')
  enClase() {}

  @RequiereModulo('lavanderia')
  sinPermiso() {}

  @SoloBorde('salud-borde')
  borde() {}

  @SoloBorde('salud-borde')
  @RequiereModulo('lavanderia')
  bordeConModulo() {}

  @SoloSesion()
  sesion() {}

  @SoloSesion()
  @RequiereModulo('lavanderia')
  sesionConModulo() {}
}

@RequiereModulo('lavanderia')
class ClaseDeLavanderia {}

const [ACTIVA, OTRA] = [IDS.sedeA1, IDS.sedeA2];
const acceso: AccesoDePeticion = {
  miembroId: IDS.sedeB1,
  esDueno: true,
  sedeActivaId: ACTIVA,
  rol: 'dueno',
  permisos: ['sedes.gestionar'],
  // La activa no va primera: la guarda no puede confiar en el orden.
  sedes: [OTRA, ACTIVA].map((sedeId) => ({ sedeId, nombre: sedeId, rol: 'dueno' as const })),
  soloLectura: false,
};
const sesion = { cuentaId: IDS.sedeB1, empresaId: IDS.empresaA, sesionId: 's', metodo: 'pwd' };
const con = (modulo: string, vence: string | null = null, sedeId: string = ACTIVA) => ({
  ...otorgar(modulo, '2026-01-01', vence),
  sedeId,
});
const VENCIDO = '2026-02-01';

function pedir(
  ruta: keyof Rutas,
  movimientos: readonly MovimientoDeSede[] = [],
  {
    method = 'GET',
    clase = Rutas,
    ...resto
  }: { method?: string; clase?: Type; acceso?: AccesoDePeticion | undefined } = {},
) {
  const ahora = () => dia('2026-03-01');
  const { repositorio } = derechosEnMemoria(ahora, movimientos);
  const guarda = new ModulosGuard(new Reflector(), new ConsultarDerechos(repositorio, { ahora }));
  const peticion = { method, sesion, acceso, ...resto };
  const contexto = {
    getHandler: () => Rutas.prototype[ruta],
    getClass: () => clase,
    switchToHttp: () => ({ getRequest: () => peticion }),
  } as unknown as ExecutionContext;
  return guarda.canActivate(contexto).then(
    () => peticion.acceso,
    (error: unknown) => {
      if (error instanceof ExcepcionPublica) return error.detalle.codigo;
      throw error;
    },
  );
}

describe('ModulosGuard', () => {
  it('con el módulo activo no le quita la solo lectura a quien ya la traía (soporte, ADR-0044)', async () => {
    const mirando = { acceso: { ...acceso, soloLectura: true } };
    expect(await pedir('delPermiso', [con('servicios')], mirando)).toMatchObject({
      soloLectura: true,
    });
  });
  it('exige el módulo del permiso aunque la ruta no lleve @RequiereModulo', async () => {
    expect(await pedir('delPermiso')).toBe('modulo.no_contratado');
    expect(await pedir('delPermiso', [con('servicios')])).toMatchObject({ soloLectura: false });
  });

  it('con dos módulos manda el más cerrado, sea cual sea', async () => {
    expect(await pedir('deAmbos', [con('servicios')])).toBe('modulo.no_contratado');
    expect(await pedir('deAmbos', [con('lavanderia')])).toBe('modulo.no_contratado');
    for (const movimientos of [
      [con('servicios'), con('lavanderia', VENCIDO)],
      [con('servicios', VENCIDO), con('lavanderia')],
    ]) {
      expect(await pedir('deAmbos', movimientos)).toMatchObject({ soloLectura: true });
      expect(await pedir('deAmbos', movimientos, { method: 'POST' })).toContain(
        'modulo.solo_lectura',
      );
    }
  });

  it('el módulo de la clase y el del método se exigen los dos', async () => {
    const enClase = (...m: MovimientoDeSede[]) => pedir('enClase', m, { clase: ClaseDeLavanderia });
    expect(await enClase(con('mantenimiento'))).toBe('modulo.no_contratado');
    expect(await enClase(con('lavanderia'))).toBe('modulo.no_contratado');
    expect(await enClase(con('mantenimiento'), con('lavanderia'))).toMatchObject({
      soloLectura: false,
    });
  });

  it('al escribir, una sede apagada no entra en el alcance a través de otra encendida', async () => {
    const m = [con('servicios'), con('servicios', VENCIDO, OTRA)];
    const sedes = async (method: string) =>
      ((await pedir('delPermiso', m, { method })) as AccesoDePeticion).sedes.map((s) => s.sedeId);
    expect(await sedes('GET')).toEqual([OTRA, ACTIVA]);
    expect(await sedes('POST')).toEqual([ACTIVA]);
  });

  it('decide por la sede activa, no por la primera de la lista', async () => {
    const soloEnOtra = [con('servicios', null, OTRA)];
    expect(await pedir('delPermiso', soloEnOtra)).toBe('modulo.no_contratado');
    const apagadoEnOtra = [con('servicios'), con('servicios', VENCIDO, OTRA)];
    expect(await pedir('delPermiso', apagadoEnOtra)).toMatchObject({ soloLectura: false });
  });

  it('las rutas de borde y de solo sesión pasan sin acceso; con un módulo quedan cerradas', async () => {
    expect(await pedir('borde', [], { acceso: undefined })).toBeUndefined();
    expect(await pedir('sesion', [], { acceso: undefined })).toBeUndefined();
    // Aun con el módulo encendido y un acceso en la petición.
    for (const ruta of ['bordeConModulo', 'sesionConModulo', 'sinPermiso'] as const) {
      expect(await pedir(ruta, [con('lavanderia')])).toBe('acceso.sin_politica');
    }
  });
});

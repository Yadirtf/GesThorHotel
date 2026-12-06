import { describe, expect, it } from 'vitest';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { VerificacionRol } from '../../../src/compartido/infraestructura/base-datos/verificacion-rol';
import type { Configuracion } from '../../../src/compartido/infraestructura/configuracion/configuracion';

const conexion = (fila: unknown, falla = false) =>
  ({
    pool: {
      query: () => (falla ? Promise.reject(new Error('caída')) : Promise.resolve({ rows: [fila] })),
    },
  }) as unknown as ConexionBaseDatos;
const config = (entorno: Configuracion['entorno']) => ({ entorno }) as Configuracion;
const verificar = (fila: unknown, entorno: Configuracion['entorno'], falla = false) =>
  new VerificacionRol(conexion(fila, falla), config(entorno)).onApplicationBootstrap();

describe('VerificacionRol', () => {
  it('no arranca en producción con un rol que salta RLS si ya hay tablas protegidas', async () => {
    await expect(
      verificar({ saltaRls: true, hayTablasConRls: true }, 'production'),
    ).rejects.toThrow('gesthor_app');
  });

  it('solo avisa si aún no hay tablas de negocio o fuera de producción', async () => {
    await expect(
      verificar({ saltaRls: true, hayTablasConRls: false }, 'production'),
    ).resolves.toBeUndefined();
    await expect(
      verificar({ saltaRls: true, hayTablasConRls: true }, 'development'),
    ).resolves.toBeUndefined();
  });

  it('arranca con un rol sin privilegios', async () => {
    await expect(
      verificar({ saltaRls: false, hayTablasConRls: true }, 'production'),
    ).resolves.toBeUndefined();
  });

  it('no bloquea el arranque si la base no responde ni si no está configurada', async () => {
    await expect(verificar(null, 'production', true)).resolves.toBeUndefined();
    await expect(
      new VerificacionRol(null, config('production')).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
  });
});

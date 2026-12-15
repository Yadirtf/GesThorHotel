import { describe, expect, it } from 'vitest';
import type { ConexionBaseDatos } from '../../../src/compartido/infraestructura/base-datos/conexion-base-datos';
import { VerificacionRolSesion } from '../../../src/compartido/infraestructura/base-datos/verificacion-rol-sesion';
import type { Configuracion } from '../../../src/compartido/infraestructura/configuracion/configuracion';

const conexion = (fila: unknown, falla = false) =>
  ({
    pool: {
      query: () => (falla ? Promise.reject(new Error('caída')) : Promise.resolve({ rows: [fila] })),
    },
  }) as unknown as ConexionBaseDatos;
const config = (entorno: Configuracion['entorno']) => ({ entorno }) as Configuracion;
const verificar = (fila: unknown, entorno: Configuracion['entorno'], falla = false) =>
  new VerificacionRolSesion(conexion(fila, falla), config(entorno)).onApplicationBootstrap();

describe('VerificacionRolSesion', () => {
  it('arranca con gesthor_sesion sin privilegios', async () => {
    await expect(
      verificar(
        { rol: 'gesthor_sesion', usuario: 'gesthor_sesion', saltaRls: false },
        'production',
      ),
    ).resolves.toBeUndefined();
  });

  it('en producción no arranca con otro rol ni con uno que salta RLS', async () => {
    await expect(verificar({ rol: 'gesthor_app', saltaRls: false }, 'production')).rejects.toThrow(
      'gesthor_sesion',
    );
    await expect(
      verificar({ rol: 'gesthor_sesion', usuario: 'gesthor_sesion', saltaRls: true }, 'production'),
    ).rejects.toThrow('DATABASE_URL_SESION');
    await expect(verificar(undefined, 'production')).rejects.toThrow('DATABASE_URL_SESION');
    // SET ROLE gesthor_sesion desde un usuario privilegiado no cuela: RESET ROLE le devolvería todo.
    await expect(
      verificar({ rol: 'gesthor_sesion', usuario: 'neondb_owner', saltaRls: false }, 'production'),
    ).rejects.toThrow('DATABASE_URL_SESION');
    await expect(verificar(null, 'production', true)).rejects.toThrow('No se pudo verificar');
  });

  it('fuera de producción solo avisa; sin conexión configurada no verifica nada', async () => {
    await expect(
      verificar({ rol: 'postgres', saltaRls: true }, 'development'),
    ).resolves.toBeUndefined();
    await expect(verificar(null, 'development', true)).resolves.toBeUndefined();
    await expect(
      new VerificacionRolSesion(null, config('production')).onApplicationBootstrap(),
    ).resolves.toBeUndefined();
  });
});

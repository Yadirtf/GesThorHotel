import { esRolSede } from '../../src/compartido/dominio/permisos';
import { DIRECTORIO_CUENTAS } from '../../src/modulos/identidad/aplicacion/puertos/directorio';
import type { INestApplication, Type } from '@nestjs/common';
import request from 'supertest';
import type { AccesosMiembro } from '../../src/modulos/empresas/aplicacion/puertos/accesos';
import { REPOSITORIO_ACCESOS } from '../../src/modulos/empresas/aplicacion/puertos/accesos';
import { REPOSITORIO_EQUIPO } from '../../src/modulos/empresas/aplicacion/puertos/equipo';
import { AutenticarAcceso } from '../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { IniciarSesion } from '../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { equipoEnMemoria, ficha, SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import {
  armarSesiones,
  CONTRASENA,
  CORREO,
  SIN_SOPORTE,
} from '../unitarias/identidad/sesiones-en-memoria';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

export const MIEMBRO = 'aaaaaaaa-0000-4000-8000-0000000000aa';
export const ROSA = 'aaaaaaaa-0000-4000-8000-0000000000bb';

/**
 * La app con sesiones en memoria y accesos que la prueba cambia en vivo: así se recorre la matriz de
 * autorización por rol y sede sin base de datos. Devuelve un token de acceso real (firmado).
 */
export async function armarAutorizacion(
  controladores: Type[] = [],
  extras: (
    equipo: ReturnType<typeof equipoEnMemoria>,
  ) => { provide: symbol | Type; useValue: unknown }[] = () => [],
  conexion: unknown = null,
) {
  let accesos: AccesosMiembro | null = null;
  const equipo = equipoEnMemoria([
    ficha(MIEMBRO, { esDueno: true }),
    ficha(ROSA, { roles: [{ sedeId: SEDE_1, rol: 'recepcion' }] }),
  ]);
  const { dependencias } = armarSesiones();
  const app: INestApplication = await crearAppPrueba(conexion, configuracionPrueba, controladores, [
    { provide: IniciarSesion, useValue: new IniciarSesion(dependencias) },
    {
      provide: AutenticarAcceso,
      useValue: new AutenticarAcceso(dependencias.firmador, dependencias.sesiones, SIN_SOPORTE),
    },
    { provide: REPOSITORIO_ACCESOS, useValue: { leer: () => Promise.resolve(accesos) } },
    { provide: REPOSITORIO_EQUIPO, useValue: equipo.repositorio },
    { provide: DIRECTORIO_CUENTAS, useValue: equipo.directorio },
    ...extras(equipo),
  ]);
  const api = request(servidor(app));
  const entrada = await api
    .post('/api/v1/sesion')
    .set('Origin', 'http://localhost:5173')
    .set('X-Gesthor-Csrf', '1')
    .send({ correo: CORREO, contrasena: CONTRASENA });
  const token = (entrada.body as { tokenAcceso: string }).tokenAcceso;
  return {
    app,
    api,
    token,
    equipo,
    con: (r: request.Test, sede?: string) => {
      const conToken = r.set('Authorization', `Bearer ${token}`);
      return sede ? conToken.set('X-Gesthor-Sede', sede) : conToken;
    },
    // Lo que lee la guarda y lo que relee el caso de uso bajo bloqueo cuentan la misma historia.
    darAccesos: (nuevos: AccesosMiembro | null) => {
      accesos = nuevos;
      const yo = equipo.miembros.get(MIEMBRO);
      if (!yo || !nuevos) return;
      equipo.miembros.set(MIEMBRO, {
        ...yo,
        esDueno: nuevos.esDueno,
        roles: nuevos.sedes.flatMap((s) =>
          esRolSede(s.rol) ? [{ sedeId: s.sedeId, rol: s.rol }] : [],
        ),
      });
    },
  };
}

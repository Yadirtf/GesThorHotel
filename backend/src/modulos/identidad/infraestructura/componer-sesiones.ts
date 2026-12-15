import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { EjecutorIdentidad } from '../../../compartido/infraestructura/base-datos/ejecutor-identidad';
import type { RepositorioCredenciales } from '../aplicacion/puertos/credenciales';
import type { FirmadorTokens } from '../aplicacion/puertos/firmador';
import type { RepositorioFrenos } from '../aplicacion/puertos/frenos';
import type { RepositorioPerfil } from '../aplicacion/puertos/perfil';
import type { RepositorioSesiones } from '../aplicacion/puertos/sesiones';
import { CredencialesPg } from './credenciales-pg';
import { FirmadorJose } from './firmador-jose';
import { FrenosPg } from './frenos-pg';
import { llaveDeSemilla } from './llaves-ed25519';
import { PerfilPg } from './perfil-pg';
import { SesionesPg } from './sesiones-pg';

export interface RepositoriosIdentidad {
  readonly credenciales: RepositorioCredenciales;
  readonly frenos: RepositorioFrenos;
  readonly sesiones: RepositorioSesiones;
  readonly perfil: RepositorioPerfil;
}

const sinBase = (): never => {
  throw new Error('Sin DATABASE_URL no hay sesiones');
};

/** Sin base de datos los casos de uso no llegan a usarlos: el firmador queda en null y responden 503. */
const REPOSITORIOS_SIN_BASE: RepositoriosIdentidad = {
  credenciales: { leer: sinBase },
  frenos: { leer: sinBase, guardar: sinBase, limpiar: sinBase },
  sesiones: { abrir: sinBase, rotar: sinBase, cerrar: sinBase, vigente: sinBase },
  perfil: { leer: sinBase },
};

/** Arma las piezas de infraestructura de las sesiones. Lo usa solo identidad.module.ts. */
export const componerSesiones = {
  /** null sin llave (producción sin CLAVE_SESION) o sin base: entonces no se abren sesiones. */
  firmador(
    llaves: readonly string[],
    reloj: Reloj,
    ejecutor: EjecutorIdentidad | null,
  ): FirmadorTokens | null {
    const [vigente, ...anteriores] = llaves.map(llaveDeSemilla);
    if (!vigente || ejecutor === null) return null;
    return new FirmadorJose([vigente, ...anteriores], () => reloj.ahora());
  },

  repositorios(ejecutor: EjecutorIdentidad | null): RepositoriosIdentidad {
    if (ejecutor === null) return REPOSITORIOS_SIN_BASE;
    return {
      credenciales: new CredencialesPg(ejecutor),
      frenos: new FrenosPg(ejecutor),
      sesiones: new SesionesPg(ejecutor),
      perfil: new PerfilPg(ejecutor),
    };
  },
};

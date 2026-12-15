import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { CredencialesEntrada, ErrorSesion, SesionActiva } from '../dominio/sesion';
import type { ServicioSesion } from './puertos/servicio-sesion';

/** Casos de uso de la sesión que la presentación recibe ya construidos. */
export interface CasosSesion {
  /** Entra con correo y contraseña y trae quién es. */
  readonly entrar: (
    credenciales: CredencialesEntrada,
  ) => Promise<Resultado<SesionActiva, ErrorSesion>>;
  /** Al abrir la app: si la cookie sigue viva, recupera la sesión sin pedir la contraseña. */
  readonly recuperar: () => Promise<Resultado<SesionActiva, ErrorSesion>>;
  /** Renueva el token antes de que venza; devuelve el nuevo vencimiento. */
  readonly renovar: () => Promise<Resultado<Date, ErrorSesion>>;
  readonly salir: () => Promise<Resultado<void, ErrorSesion>>;
}

const ESPERA_OTRA_PESTANA_MS = 400;
/** Pasada la gracia de 30 s, un refresh viejo ya no es «otra pestaña»: el servidor lo trata como reuso. */
const FIN_DE_GRACIA_MS = 31_000;

export function crearCasosSesion(
  servicio: ServicioSesion,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): CasosSesion {
  /**
   * Si otra pestaña acaba de renovar, su cookie nueva ya está en el navegador: basta reintentar. Si aun así la
   * cookie sigue vieja, alguien más rotó este refresh (quizá uno robado): pasada la gracia, el servidor lo
   * reconoce como reuso y revoca toda la sesión, también la del ladrón.
   */
  const renovar = async () => {
    const primero = await servicio.renovar();
    if (primero.ok || primero.error.tipo !== 'reintentar') return primero;
    await esperar(ESPERA_OTRA_PESTANA_MS);
    const segundo = await servicio.renovar();
    if (segundo.ok || segundo.error.tipo !== 'reintentar') return segundo;
    await esperar(FIN_DE_GRACIA_MS);
    return servicio.renovar();
  };

  const conPerfil = async (
    vence: Resultado<Date, ErrorSesion>,
  ): Promise<Resultado<SesionActiva, ErrorSesion>> => {
    if (!vence.ok) return vence;
    const perfil = await servicio.perfil();
    return perfil.ok ? exito({ perfil: perfil.valor, venceEn: vence.valor }) : fallo(perfil.error);
  };

  return {
    entrar: async (credenciales) => conPerfil(await servicio.entrar(credenciales)),
    recuperar: async () => conPerfil(await renovar()),
    renovar,
    salir: () => servicio.cerrar(),
  };
}

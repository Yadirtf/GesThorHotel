import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { SesionIniciada } from './iniciar-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { RepositorioSesiones } from './puertos/sesiones';

/**
 * Cambia el refresh por uno nuevo y emite otro token de acceso. Un refresh ya usado revoca la sesión entera
 * (lo hace la base); dentro de la gracia de 30 s solo pide reintentar, porque es otra pestaña.
 */
export class RenovarSesion {
  constructor(
    private readonly sesiones: RepositorioSesiones,
    private readonly firmador: FirmadorTokens | null,
    private readonly secretos: GeneradorSecretos,
  ) {}

  async ejecutar(refresh: string | null): Promise<Resultado<SesionIniciada, ErrorSesion>> {
    if (this.firmador === null) return fallo(erroresSesion.noConfigurada());
    if (refresh === null) return fallo(erroresSesion.invalida());
    const nuevo = this.secretos.refresh();
    const rotacion = await this.sesiones.rotar(refresh, nuevo);
    if (rotacion.tipo === 'gracia') return fallo(erroresSesion.reintentar());
    if (rotacion.tipo !== 'rotada') return fallo(erroresSesion.invalida());
    // El método del token original no se guarda: una sesión renovada vale como contraseña (#62 lo afina).
    const acceso = await this.firmador.firmar({ ...rotacion.sesion, metodo: 'pwd' });
    return exito({ acceso, refresh: nuevo });
  }
}

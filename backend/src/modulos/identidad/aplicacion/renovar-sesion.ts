import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { type ErrorSesion, erroresSesion } from './errores-sesion';
import type { SesionIniciada } from './iniciar-sesion';
import type { FirmadorTokens } from './puertos/firmador';
import type { GeneradorSecretos } from './puertos/secretos';
import type { RepositorioSesiones } from './puertos/sesiones';

/**
 * Cambia el refresh por uno nuevo y emite otro token de acceso. Un refresh ya usado revoca la sesión entera
 * (lo hace la base), salvo que su reemplazo nunca se haya usado: la respuesta se perdió y se emite otro (#282).
 * Dentro de la gracia de 30 s solo pide reintentar.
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
    // El token renovado conserva cómo se entró (contraseña, segundo factor o PIN): lo guarda la sesión.
    const acceso = await this.firmador.firmar(rotacion.sesion);
    return exito({ acceso, refresh: nuevo });
  }
}

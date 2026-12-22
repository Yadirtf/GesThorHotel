import { type Resultado, exito, fallo } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type ErrorPinInvalido, leerPinNuevo } from '../dominio/pin';
import { type ErrorPin, erroresPin } from './errores-pin';
import type { RepositorioFrenos } from './puertos/frenos';
import type { ContextoCuenta } from './puertos/gestion-segundo-factor';
import type { Hasheador } from './puertos/hasheador';
import type { MiPin, RepositorioPines } from './puertos/pines';
import { segundosHasta } from './verificar-credencial';

export type EstadoMiPin = Pick<MiPin, 'activo' | 'disponible'>;

/**
 * El PIN propio (#66): crearlo o cambiarlo pide la contraseña, porque una sesión ajena abierta no basta para dejar una
 * entrada permanente. Esos intentos tienen su propio freno por cuenta, distinto del de iniciar sesión.
 */
export class GestionarMiPin {
  constructor(
    private readonly pines: RepositorioPines,
    private readonly hasheador: Hasheador,
    private readonly frenos: RepositorioFrenos,
    private readonly reloj: Reloj,
  ) {}

  async estado(ctx: ContextoCuenta): Promise<EstadoMiPin> {
    const mio = await this.pines.mio(ctx);
    return { activo: mio?.activo ?? false, disponible: mio?.disponible ?? false };
  }

  async definir(
    ctx: ContextoCuenta,
    pinEscrito: string,
    contrasena: string,
  ): Promise<Resultado<void, ErrorPin | ErrorPinInvalido>> {
    const pin = leerPinNuevo(pinEscrito);
    if (!pin.ok) return pin;
    const mio = await this.pines.mio(ctx);
    if (!mio?.disponible) return fallo(erroresPin.noDisponible());
    const ahora = this.reloj.ahora();
    const clave = `pin:${ctx.cuentaId}`;
    // Se cuenta con el cupo de Argon2 ya tomado: un 503 no gasta intentos.
    const { bloqueadoHasta, yaBloqueado, coincide } = await this.hasheador.conCupo(
      async (comparar) => {
        const intento = await this.frenos.contarIntento(clave, '', ahora);
        const vale = !intento.yaBloqueado && (await comparar(mio.hashContrasena, contrasena));
        return { ...intento, coincide: vale };
      },
    );
    if (yaBloqueado && bloqueadoHasta) {
      return fallo(erroresPin.espera(segundosHasta(bloqueadoHasta, ahora)));
    }
    if (!coincide) {
      return fallo(
        bloqueadoHasta
          ? erroresPin.espera(segundosHasta(bloqueadoHasta, ahora))
          : erroresPin.contrasenaInvalida(),
      );
    }
    await this.frenos.limpiar(clave, '');
    const hash = await this.hasheador.hashear(pin.valor);
    const guardado = await this.pines.guardar(ctx, hash, mio.hashContrasena);
    return guardado ? exito(undefined) : fallo(erroresPin.noDisponible());
  }

  async quitar(ctx: ContextoCuenta): Promise<void> {
    await this.pines.guardar(ctx, null, null);
  }
}

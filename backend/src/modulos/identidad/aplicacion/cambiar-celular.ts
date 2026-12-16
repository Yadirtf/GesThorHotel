import { type Resultado, exito, fallo } from '@gesthor/dominio';
import { base32 } from '../dominio/base32';
import { leerCodigoApp, uriInscripcion } from '../dominio/segundo-factor';
import { pasoDelCodigo } from './comprobar-codigo';
import { type ErrorGestion, erroresGestion } from './errores-gestion';
import type { ContextoCuenta } from './puertos/gestion-segundo-factor';
import {
  type Credenciales,
  type DependenciasGestion,
  fallarReautenticacion,
  reautenticar,
} from './reautenticar';

/** El celular nuevo por conectar: el secreto se ve esta única vez. */
export interface CambioIniciado {
  readonly desafio: string;
  readonly venceEn: Date;
  readonly secreto: string;
  readonly uri: string;
}

/**
 * Cambiar de celular (#176) en dos pasos: con contraseña y código se recibe un secreto nuevo; con el primer
 * código de la app nueva reemplaza al anterior. Hasta entonces el celular anterior sigue sirviendo.
 */
export class CambiarCelular {
  constructor(private readonly d: DependenciasGestion) {}

  async iniciar(
    ctx: ContextoCuenta,
    credenciales: Credenciales,
    etiqueta: string,
  ): Promise<Resultado<CambioIniciado, ErrorGestion>> {
    const { cifrador } = this.d;
    if (cifrador === null) return fallo(erroresGestion.noConfigurada());
    const prueba = await reautenticar(this.d, ctx, credenciales);
    if (!prueba.ok) return prueba;
    const secreto = this.d.totp.secretoNuevo();
    const desafio = this.d.secretos.refresh();
    const nuevo = cifrador.cifrar(secreto, ctx.cuentaId);
    const venceEn = await this.d.gestion.iniciarCambio(ctx, prueba.valor, desafio, nuevo);
    if (venceEn === null) return fallarReautenticacion(this.d, ctx);
    const enTexto = base32(secreto);
    return exito({ desafio, venceEn, secreto: enTexto, uri: uriInscripcion(enTexto, etiqueta) });
  }

  /** Con el primer código de la app nueva: el secreto nuevo queda y se cierran las demás sesiones. */
  async confirmar(
    ctx: ContextoCuenta,
    desafio: string,
    texto: string,
  ): Promise<Resultado<void, ErrorGestion>> {
    const { cifrador } = this.d;
    if (cifrador === null) return fallo(erroresGestion.noConfigurada());
    const nuevo = await this.d.gestion.contarIntentoCambio(ctx, desafio);
    if (nuevo === null) return fallo(erroresGestion.cambioVencido());
    const secreto = cifrador.descifrar(nuevo, ctx.cuentaId);
    if (secreto === null) return fallo(erroresGestion.cambioVencido());
    const codigo = leerCodigoApp(texto);
    const paso = codigo && pasoDelCodigo(this.d.totp, secreto, codigo, this.d.reloj.ahora(), null);
    if (!paso) return fallo(erroresGestion.codigoInvalido());
    const hecho = await this.d.gestion.confirmarCambio(ctx, desafio, nuevo, paso);
    return hecho ? exito(undefined) : fallo(erroresGestion.cambioVencido());
  }
}

import { exito, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { type PeticionEncender, validarEncender } from '../dominio/encender';
import type { ErrorDerecho } from '../dominio/errores-derecho';
import { fechaEnColombia, type MovimientoNuevo } from '../dominio/movimiento';
import { type PeticionRetiro, validarRetiro } from '../dominio/retirar-cortesia';
import { cortesDePago } from '../dominio/retirar-pago';
import type {
  CambiosDerechos,
  EscritorDerechos,
  FuenteCatalogo,
} from './puertos/escritor-derechos';

/**
 * Enciende y apaga módulos de la sede activa del contexto (#64, ADR-0011). Es interno: solo lo llaman el pago
 * aprobado (DerechosDePago, #82) y la consola (DarCortesia, #74; RetirarCortesia, #112), nunca una ruta con sesión del hotel; lo exige la regla
 * `derechos-sin-otros-caminos`. Cada sede va en su transacción: quien otorgue en varias reintenta las que falten,
 * porque repetir no cambia nada. Devuelve los movimientos que registró; ninguno si ya estaba hecho.
 */
export class CambiarDerechos {
  constructor(
    private readonly derechos: EscritorDerechos,
    private readonly catalogo: FuenteCatalogo,
  ) {}

  /** `version`: el catálogo con el que se contrató; sin ella, el que rige hoy. */
  encender(
    contexto: ContextoEmpresa,
    peticion: PeticionEncender,
    version?: string,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.aplicar(contexto, 'suscripciones.modulo-encendido', (c) =>
      validarEncender(
        peticion,
        c,
        version === undefined
          ? this.catalogo.vigenteEn(fechaEnColombia(c.ahora))
          : this.catalogo.versiones.find((v) => v.version === version),
      ),
    );
  }

  /** Apaga pruebas y regalos; lo pagado solo lo apaga su devolución. */
  retirarCortesia(
    contexto: ContextoEmpresa,
    peticion: PeticionRetiro,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.aplicar(contexto, 'suscripciones.modulo-apagado', (c) =>
      validarRetiro(peticion, c, this.catalogo.versiones),
    );
  }

  /** Apaga lo que encendió un pago que se devolvió. */
  retirarPago(
    contexto: ContextoEmpresa,
    pagoRef: string,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.aplicar(contexto, 'suscripciones.modulo-apagado', (c) =>
      exito(cortesDePago(pagoRef, c)),
    );
  }

  private aplicar(
    contexto: ContextoEmpresa,
    tipo: TipoEvento,
    validar: (c: CambiosDerechos) => Resultado<readonly MovimientoNuevo[], ErrorDerecho>,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.derechos.cambiar(contexto, async (c) => {
      const movimientos = validar(c);
      if (!movimientos.ok || movimientos.valor.length === 0) return movimientos;
      await c.agregar(movimientos.valor);
      // El motivo es texto libre: se queda en la bitácora y no viaja en el evento.
      await c.registrar(
        movimientos.valor.map(({ modulo, origen, desde, venceEn }) => ({
          tipo,
          ocurridoEn: c.ahora,
          carga: { modulo, origen, desde, venceEn },
        })),
      );
      return exito(movimientos.valor);
    });
  }
}

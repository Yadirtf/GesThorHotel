import { exito, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { type PeticionApagar, validarApagar } from '../dominio/apagar';
import { type PeticionEncender, validarEncender } from '../dominio/encender';
import type { ErrorDerecho } from '../dominio/errores-derecho';
import type { MovimientoNuevo } from '../dominio/movimiento';
import type {
  CambiosDerechos,
  EscritorDerechos,
  FuenteCatalogo,
} from './puertos/escritor-derechos';

const MS_HORA = 3_600_000;
/** Fecha de Colombia (UTC-5 todo el año) en la que se elige la versión del catálogo. */
const fechaEnColombia = (instante: Date): string =>
  new Date(instante.getTime() - 5 * MS_HORA).toISOString().slice(0, 10);

/**
 * Enciende y apaga módulos de la sede activa del contexto (#64, ADR-0011). Es interno: solo lo llamarán el pago
 * aprobado (#82) y la consola (#112), nunca una ruta con sesión del hotel; lo exige la regla
 * `derechos-sin-otros-caminos`. Cada sede va en su transacción: quien otorgue en varias reintenta las que falten,
 * porque repetir no cambia nada. Devuelve los movimientos que registró; ninguno si ya estaba hecho.
 */
export class CambiarDerechos {
  constructor(
    private readonly derechos: EscritorDerechos,
    private readonly catalogo: FuenteCatalogo,
  ) {}

  encender(
    contexto: ContextoEmpresa,
    peticion: PeticionEncender,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.aplicar(contexto, 'suscripciones.modulo-encendido', (c) =>
      validarEncender(peticion, c, this.catalogo.vigenteEn(fechaEnColombia(c.ahora))),
    );
  }

  apagar(
    contexto: ContextoEmpresa,
    peticion: PeticionApagar,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.aplicar(contexto, 'suscripciones.modulo-apagado', (c) =>
      validarApagar(peticion, c, this.catalogo.versiones),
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

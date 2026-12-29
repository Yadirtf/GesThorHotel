import { textoCuando, textoDia } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { hoyEnElHotel } from '@/funcionalidades/reservas';

import type { Folio } from '../dominio/folio';
import { quienReabre } from '../dominio/salida';
import type { Cuenta } from './use-cuenta';

/** Ya se fue: cuándo se anotó, y deshacerlo mientras se puede. */
export function EstadoSalida({
  folio: { cierre },
  cuenta,
  supervisaSalidas,
  alPedirContrasena,
  alDeshacer,
}: {
  readonly folio: Folio;
  readonly cuenta: Cuenta;
  /** Lo deshace aunque ya haya pasado una hora. */
  readonly supervisaSalidas: boolean;
  readonly alPedirContrasena: (() => void) | null;
  readonly alDeshacer: () => void;
}) {
  if (!cierre) return null;
  const quien = quienReabre(cierre, new Date(cuenta.lectura?.leidoEn ?? 0), supervisaSalidas);
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <InsigniaEstado tono="neutro" icono="check">
          Ya salió
        </InsigniaEstado>
        <span className="text-detalle text-texto-suave">{textoCuando(cierre.registradaEn)}</span>
      </p>
      {quien.puede ? (
        alPedirContrasena ? (
          <>
            <p className="text-detalle text-texto-suave">
              ¿Hay un error? Entra con tu contraseña para deshacer el check-out.
            </p>
            <Boton
              variante="fantasma"
              className="-ml-(--relleno-control) text-left whitespace-normal"
              onClick={alPedirContrasena}
            >
              Entrar con contraseña
            </Boton>
          </>
        ) : (
          <Boton
            variante="fantasma"
            className="-ml-(--relleno-control) text-left whitespace-normal"
            onClick={alDeshacer}
          >
            Deshacer check-out
          </Boton>
        )
      ) : quien.hasta ? (
        <p className="text-detalle text-texto-suave">
          ¿Hay un error? El dueño o el administrador pueden deshacerlo hasta el{' '}
          {textoDia(quien.hasta, hoyEnElHotel())}.
        </p>
      ) : null}
    </div>
  );
}

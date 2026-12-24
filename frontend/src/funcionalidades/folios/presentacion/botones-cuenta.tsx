import { Boton } from '@/compartido/ui/boton';
import { hoyEnElHotel, type Reserva } from '@/funcionalidades/reservas';

import { conSaldoAFavor, debe, devolverPideAutorizacion, type Folio } from '../dominio/folio';
import type { Acciones } from './use-acciones';

interface PropiedadesBotones {
  readonly folio: Folio;
  readonly reserva: Reserva;
  /** Entró con PIN: cobrar y devolver piden contraseña. */
  readonly alPedirContrasena: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  readonly acciones: Acciones;
}

/** Lo que se paga antes de llegar. Si ya canceló, paga el cobro por cancelar. */
export const esAnticipo = ({ cancelacion, entrada }: Reserva): boolean =>
  !cancelacion && hoyEnElHotel() < entrada;

const hayAFavor = (folio: Folio): boolean => conSaldoAFavor(folio).length > 0;
const puedeDevolver = ({
  folio,
  reserva,
  puedeAnularPagos,
}: Omit<PropiedadesBotones, 'acciones'>): boolean =>
  hayAFavor(folio) &&
  (puedeAnularPagos || !devolverPideAutorizacion(folio, reserva.entrada, hoyEnElHotel()));

export const hayQueHacer = (de: Omit<PropiedadesBotones, 'acciones'>): boolean =>
  de.folio.admiteConsumos || debe(de.folio) || puedeDevolver(de);

/** Lo que se puede hacer con la cuenta; primario, lo que falta para dejarla en cero. */
export function Botones(propiedades: PropiedadesBotones) {
  const { folio, reserva, alPedirContrasena } = propiedades;
  const { abrirConsumo, abrirPago, abrirDevolucion } = propiedades.acciones;
  const seCobra = debe(folio);
  const seDevuelve = !seCobra && puedeDevolver(propiedades);
  const hayPago = folio.movimientos.some(({ tipo, anulado }) => tipo === 'pago' && !anulado);
  return (
    <>
      {folio.admiteConsumos ? (
        <Boton variante={seCobra || seDevuelve ? 'secundario' : 'primario'} onClick={abrirConsumo}>
          Agregar consumo
        </Boton>
      ) : null}
      {seCobra ? (
        <Boton onClick={alPedirContrasena ?? abrirPago}>
          {`Registrar ${hayPago ? 'otro ' : ''}${esAnticipo(reserva) ? 'anticipo' : 'pago'}`}
        </Boton>
      ) : null}
      {seDevuelve ? (
        <Boton onClick={alPedirContrasena ?? abrirDevolucion}>Registrar devolución</Boton>
      ) : null}
    </>
  );
}

/** Si una cuenta debe y otra tiene a favor, la devolución va con el saldo: en la barra no caben tres botones. */
export function JuntoAlSaldo(propiedades: PropiedadesBotones) {
  const { folio, reserva, alPedirContrasena, acciones } = propiedades;
  const seCobra = debe(folio);
  const seDevuelve = puedeDevolver(propiedades);
  const pide = [
    ...(seCobra ? [esAnticipo(reserva) ? 'un anticipo' : 'un pago'] : []),
    ...(seDevuelve ? ['una devolución'] : []),
  ];
  return (
    <>
      {hayAFavor(folio) && !seDevuelve ? (
        <p className="text-detalle text-texto-suave">
          La devolución la registra el dueño o el administrador.
        </p>
      ) : null}
      {alPedirContrasena && pide.length > 0 ? (
        <p className="text-detalle text-texto-suave">
          Para registrar {pide.join(' o ')} te pediremos tu contraseña.
        </p>
      ) : null}
      {seCobra && seDevuelve ? (
        <Boton
          variante="secundario"
          className="w-full whitespace-normal"
          onClick={alPedirContrasena ?? acciones.abrirDevolucion}
        >
          Registrar devolución
        </Boton>
      ) : null}
    </>
  );
}

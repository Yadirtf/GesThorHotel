import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';
import { hoyEnElHotel, type Reserva } from '@/funcionalidades/reservas';

import { conSaldoAFavor, debe, devolverPideAutorizacion, type Folio } from '../dominio/folio';
import { queFaltaParaSalir } from '../dominio/salida';
import { ParaSalir } from './para-salir';
import type { Acciones } from './use-acciones';

interface PropiedadesBotones {
  readonly folio: Folio;
  readonly reserva: Reserva;
  /** Entró con PIN: cobrar y devolver piden contraseña. */
  readonly alPedirContrasena: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  /** Al check-in que falta; null: ya lo tiene o no se puede. */
  readonly enlaceCheckIn: ReactNode;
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
  de.folio.admiteConsumos || debe(de.folio) || puedeDevolver(de) || loDeSalir(de) !== null;

/** Con la cuenta en cero, lo que sigue: hacer el check-out o, si falta, el check-in. */
function loDeSalir({
  folio,
  reserva,
  enlaceCheckIn,
}: Omit<PropiedadesBotones, 'acciones'>): 'check-out' | 'check-in' | null {
  const falta = queFaltaParaSalir(folio, reserva, hoyEnElHotel());
  if (falta === 'nada') return 'check-out';
  const enCero = !debe(folio) && !hayAFavor(folio);
  return falta === 'llegada' && enCero && enlaceCheckIn ? 'check-in' : null;
}

/** Lo que se puede hacer con la cuenta; primario, lo que falta para dejarla en cero. */
export function Botones(propiedades: PropiedadesBotones) {
  const { folio, reserva, alPedirContrasena } = propiedades;
  const { abrirConsumo, abrirPago, abrirDevolucion } = propiedades.acciones;
  const seCobra = debe(folio);
  const seDevuelve = !seCobra && puedeDevolver(propiedades);
  const sigue = loDeSalir(propiedades);
  const hayPago = folio.movimientos.some(({ tipo, anulado }) => tipo === 'pago' && !anulado);
  return (
    <>
      {folio.admiteConsumos ? (
        <Boton
          variante={seCobra || seDevuelve || sigue ? 'secundario' : 'primario'}
          onClick={abrirConsumo}
        >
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
      {sigue === 'check-out' ? <BotonSalida {...propiedades} /> : null}
      {sigue === 'check-in' ? propiedades.enlaceCheckIn : null}
    </>
  );
}

/** Aparece donde estaba el de cobrar: un toque que ya iba en camino no hace el check-out. */
const TOQUE_EN_CAMINO_MS = 500;

/** Con PIN, solo el día de salida. */
function BotonSalida({
  reserva: { reservaId, salida },
  alPedirContrasena,
  acciones: { salir, hacerSalida },
}: PropiedadesBotones) {
  const deliberado = useToqueDeliberado('check-out', TOQUE_EN_CAMINO_MS);
  const conContrasena = hoyEnElHotel() > salida ? alPedirContrasena : null;
  return (
    <Boton
      cargando={salir.enviando}
      onClick={() => {
        deliberado(
          conContrasena ??
            (() => {
              hacerSalida(reservaId);
            }),
        );
      }}
    >
      {salir.enviando ? 'Haciendo el check\u2011out…' : 'Hacer el check\u2011out'}
    </Boton>
  );
}

/** Si una cuenta debe y otra tiene a favor, la devolución va con el saldo: en la barra no caben tres botones. */
export function JuntoAlSaldo(propiedades: PropiedadesBotones) {
  const { folio, reserva, alPedirContrasena, acciones } = propiedades;
  const seCobra = debe(folio);
  const seDevuelve = puedeDevolver(propiedades);
  const falta = queFaltaParaSalir(folio, reserva, hoyEnElHotel());
  const pide = [
    ...(seCobra ? [esAnticipo(reserva) ? 'un anticipo' : 'un pago'] : []),
    ...(seDevuelve ? ['una devolución'] : []),
  ];
  return (
    <>
      {hayAFavor(folio) && !seDevuelve ? (
        <p className="text-detalle text-texto-suave">
          La devolución la registra el dueño o el administrador.
          {falta === 'devolver' ? ' Después podrás hacer el check-out.' : ''}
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
      {falta === 'devolver' && !seDevuelve ? null : (
        <ParaSalir {...{ falta, folio, reserva }} seRegistra={propiedades.enlaceCheckIn !== null} />
      )}
    </>
  );
}

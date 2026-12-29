import { Boton } from '@/compartido/ui/boton';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';
import { hoyEnElHotel, type Reserva } from '@/funcionalidades/reservas';

import { conSaldoAFavor, debe, type Folio } from '../dominio/folio';
import { queFaltaParaSalir } from '../dominio/salida';
import { saleElMismoDia } from '../dominio/salir-antes';
import type { Acciones } from './use-acciones';

/** Aparece al terminar de cobrar: un toque que ya iba en camino no hace el check-out. */
const TOQUE_EN_CAMINO_MS = 500;

/** Se va antes de su día de salida (#102). Secundario: casi nadie lo necesita, y quita noches vendidas. */
export function SeVaHoy({
  folio,
  reserva,
  alPedirContrasena,
  puedeAnularPagos,
  acciones,
}: {
  readonly folio: Folio;
  readonly reserva: Reserva;
  readonly alPedirContrasena: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  readonly acciones: Acciones;
}) {
  const hoy = hoyEnElHotel();
  if (queFaltaParaSalir(folio, reserva, hoy) !== 'dia') return null;
  if (folio.siSeVaHoy !== null) {
    return folio.trasladado.esCero() ? (
      <>
        <Boton
          variante="secundario"
          className="w-full whitespace-normal"
          onClick={alPedirContrasena ?? acciones.abrirAntes}
        >
          Se va hoy
        </Boton>
        {alPedirContrasena ? <PideContrasena /> : null}
      </>
    ) : (
      <p className="text-detalle text-texto-suave">
        {puedeAnularPagos
          ? 'Para anotar que se va hoy, primero deshaz lo que se le pasó a la empresa, en «A cargo de la empresa».'
          : 'Para anotar que se va hoy, pídele al dueño o al administrador que deshaga lo que se le pasó a la empresa.'}
      </p>
    );
  }
  const enCero = !debe(folio) && conSaldoAFavor(folio).length === 0;
  if (!enCero || !saleElMismoDia(folio, reserva.salida, hoy)) return null;
  return <CheckOutHoy {...{ alPedirContrasena, acciones }} reservaId={reserva.reservaId} />;
}

function CheckOutHoy({
  reservaId,
  alPedirContrasena,
  acciones: { salir, hacerSalida },
}: {
  readonly reservaId: string;
  readonly alPedirContrasena: (() => void) | null;
  readonly acciones: Acciones;
}) {
  const deliberado = useToqueDeliberado('check-out-hoy', TOQUE_EN_CAMINO_MS);
  return (
    <>
      <Boton
        variante="secundario"
        className="w-full whitespace-normal"
        cargando={salir.enviando}
        onClick={() => {
          deliberado(
            alPedirContrasena ??
              (() => {
                hacerSalida(reservaId);
              }),
          );
        }}
      >
        {salir.enviando ? 'Haciendo el check\u2011out…' : 'Hacer el check\u2011out hoy'}
      </Boton>
      {alPedirContrasena ? <PideContrasena /> : null}
    </>
  );
}

const PideContrasena = () => (
  <p className="text-detalle text-texto-suave">Te pediremos tu contraseña.</p>
);

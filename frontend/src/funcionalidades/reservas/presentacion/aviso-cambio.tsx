import type { Fecha } from '@gesthor/dominio';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type CambioHecho, esDudoso, type ReservaPorCambiar, seDeshace } from '../dominio/cambio';
import type { Estadia } from '../dominio/reserva';
import { textoFechas } from '../dominio/textos-reserva';
import { textoSinDeshacer } from './textos-cambio';
import type { useCambiar } from './use-cambiar';

const quienEs = ({ huesped, numero }: ReservaPorCambiar): string => huesped ?? `Reserva ${numero}`;

/** Cómo quedó la reserva que se acaba de cambiar, y volver atrás si solo cambió de habitación. */
export function AvisoCambio({
  cambiar: { hecho, enDuda, abierta, error, enviando, deshacer },
  hoy,
  irA,
}: {
  readonly cambiar: ReturnType<typeof useCambiar>;
  readonly hoy: Fecha;
  /** null: esos días ya están a la vista. */
  readonly irA: (noches: Estadia) => (() => void) | null;
}) {
  if (abierta) return null;
  if (enDuda) return <AvisoEnDuda reserva={enDuda} />;
  if (!hecho) return null;
  const { antes, lugar, habitacion, deshecho } = hecho;
  const { titulo, detalle } = error
    ? textoSinDeshacer(error, antes.habitacion, habitacion)
    : textoHecho(hecho, hoy);
  const verDias = error || deshecho ? null : irA(lugar);
  return (
    <ZonaEnfocada key={`${antes.reservaId}-${String(deshecho)}-${error ?? ''}`}>
      <Aviso tono={error ? 'advertencia' : 'exito'} titulo={titulo}>
        <p>{detalle}</p>
        {seDeshace(hecho) && (!error || esDudoso(error) || error === 'muy-seguido') ? (
          <Boton
            variante="secundario"
            className="mt-3"
            cargando={enviando}
            onClick={() => void deshacer()}
          >
            {enviando ? 'Deshaciendo…' : error ? 'Reintentar' : 'Deshacer'}
          </Boton>
        ) : null}
        {verDias ? (
          <Boton variante="secundario" className="mt-3" onClick={verDias}>
            Ver esos días
          </Boton>
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

/** Primero lo que cambió. */
function textoHecho({ antes, lugar, habitacion, total, deshecho }: CambioHecho, hoy: Fecha) {
  const quien = quienEs(antes);
  const fechas = textoFechas(lugar, hoy);
  const cuanto = `Total ${textoDinero(total)}.`;
  if (deshecho) return { titulo: `Listo: ${quien} vuelve a la ${habitacion}`, detalle: cuanto };
  return lugar.habitacionId === antes.lugar.habitacionId
    ? { titulo: `${quien} queda ${fechas}`, detalle: `Habitación ${habitacion}. ${cuanto}` }
    : {
        titulo: `${quien} pasó de la ${antes.habitacion} a la ${habitacion}`,
        detalle: `${fechas.charAt(0).toUpperCase()}${fechas.slice(1)}. ${cuanto}`,
      };
}

const AvisoEnDuda = ({ reserva }: { readonly reserva: ReservaPorCambiar }) => (
  <ZonaEnfocada>
    <Aviso tono="advertencia" titulo={`No sabemos si quedó el cambio de ${quienEs(reserva)}`}>
      <p>Mira en el calendario dónde está la reserva {reserva.numero} antes de darlo por hecho.</p>
    </Aviso>
  </ZonaEnfocada>
);

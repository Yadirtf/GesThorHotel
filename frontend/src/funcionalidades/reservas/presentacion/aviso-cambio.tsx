import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  type CambioHecho,
  esDudoso,
  otrasFechas,
  type ReservaPorCambiar,
  seDeshace,
} from '../dominio/cambio';
import type { Estadia } from '../dominio/reserva';
import { textoFechas } from '../dominio/textos-reserva';
import { textoSinDeshacer } from './textos-cambio';
import type { useCambiar } from './use-cambiar';

const quienEs = ({ huesped, numero }: ReservaPorCambiar): string => huesped ?? `Reserva ${numero}`;

/** Con el aviso arriba, arrastrar algo del último piso llevaría la página hasta el primero. */
const FLOTANTE =
  'fixed inset-x-4 bottom-4 z-30 mx-auto max-w-xl rounded-tarjeta bg-superficie shadow-elevada ' +
  // Mientras se arrastra otra no tapa las filas de abajo.
  '[body:has([data-arrastrando])_&]:pointer-events-none [body:has([data-arrastrando])_&]:opacity-0';
/** En una línea: el nombre de las dos habitaciones ya lo dice todo. */
const EN_LINEA =
  'py-2 pr-2 [&>div]:flex [&>div]:grow [&>div]:flex-wrap [&>div]:items-center [&>div]:justify-between [&>div]:gap-x-3 [&>div]:space-y-0 [&>svg]:self-center';

interface PropiedadesAviso {
  readonly cambiar: ReturnType<typeof useCambiar>;
  readonly hoy: Fecha;
  /** null: esos días ya están a la vista. */
  readonly irA: (noches: Estadia) => (() => void) | null;
  /** El aviso se va y se lleva el foco: hay que devolverlo a la reserva. */
  readonly alCerrar: (reservaId: string) => void;
}

/** Cómo quedó la reserva que se acaba de cambiar, y volver atrás si solo cambió de habitación. */
export function AvisoCambio({ alCerrar, ...propiedades }: PropiedadesAviso) {
  const { hecho, enDuda, abierta, propuesto, cerrarAviso } = propiedades.cambiar;
  if (abierta) return null;
  const cerrar = ({ reservaId }: ReservaPorCambiar) => {
    cerrarAviso();
    alCerrar(reservaId);
  };
  if (enDuda) {
    return <AvisoEnDuda reserva={enDuda} alCerrar={propuesto === null ? null : cerrar} />;
  }
  return hecho ? <ComoQuedo {...propiedades} hecho={hecho} alCerrar={cerrar} /> : null;
}

const Zona = ({
  flotante,
  children,
}: {
  readonly flotante: boolean;
  readonly children: ReactNode;
}) =>
  flotante ? (
    <div data-flotante className={FLOTANTE}>
      <ZonaEnfocada>{children}</ZonaEnfocada>
    </div>
  ) : (
    <ZonaEnfocada>{children}</ZonaEnfocada>
  );

function ComoQuedo({
  cambiar: { error, enviando, deshacer },
  hecho,
  hoy,
  irA,
  alCerrar,
}: Omit<PropiedadesAviso, 'alCerrar'> & {
  readonly hecho: CambioHecho;
  readonly alCerrar: (reserva: ReservaPorCambiar) => void;
}) {
  const { antes, lugar, habitacion, deshecho, arrastrada } = hecho;
  const { titulo, detalle } = error
    ? textoSinDeshacer(error, antes.habitacion, habitacion)
    : textoHecho(hecho, hoy);
  const enLinea = arrastrada && !error && !otrasFechas(antes.lugar, lugar);
  const verDias = error || deshecho ? null : irA(lugar);
  const sePuedeDeshacer = !error || esDudoso(error) || error === 'muy-seguido';
  return (
    <Zona key={`${antes.reservaId}-${String(deshecho)}-${error ?? ''}`} flotante={arrastrada}>
      <Aviso
        tono={error ? 'advertencia' : 'exito'}
        titulo={titulo}
        {...(enLinea ? { className: EN_LINEA } : {})}
      >
        {enLinea ? null : <p>{detalle}</p>}
        <div className={cn('flex flex-wrap gap-2 empty:hidden', !enLinea && 'mt-3')}>
          {seDeshace(hecho) && sePuedeDeshacer ? (
            <Boton variante="secundario" cargando={enviando} onClick={() => void deshacer()}>
              {enviando ? 'Deshaciendo…' : error ? 'Reintentar' : 'Deshacer'}
            </Boton>
          ) : null}
          {verDias ? (
            <Boton variante="secundario" onClick={verDias}>
              Ver esos días
            </Boton>
          ) : null}
          {arrastrada ? (
            <BotonCerrar
              disabled={enviando}
              onClick={() => {
                alCerrar(antes);
              }}
            />
          ) : null}
        </div>
      </Aviso>
    </Zona>
  );
}

const BotonCerrar = (propiedades: {
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) => (
  <Boton variante="secundario" {...propiedades}>
    Cerrar
  </Boton>
);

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

const AvisoEnDuda = ({
  reserva,
  alCerrar,
}: {
  readonly reserva: ReservaPorCambiar;
  /** null: no se arrastró, así que el aviso va en su sitio y no flota. */
  readonly alCerrar: ((reserva: ReservaPorCambiar) => void) | null;
}) => (
  <Zona flotante={alCerrar !== null}>
    <Aviso tono="advertencia" titulo={`No sabemos si quedó el cambio de ${quienEs(reserva)}`}>
      <p>Mira en el calendario dónde está la reserva {reserva.numero} antes de darlo por hecho.</p>
      {alCerrar ? (
        <div className="mt-3">
          <BotonCerrar
            onClick={() => {
              alCerrar(reserva);
            }}
          />
        </div>
      ) : null}
    </Aviso>
  </Zona>
);

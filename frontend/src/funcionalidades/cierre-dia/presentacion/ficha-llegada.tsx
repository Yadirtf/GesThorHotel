import { diasEntre, type Fecha } from '@gesthor/dominio';
import { type ReactNode, useId } from 'react';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { Boton } from '@/compartido/ui/boton';
import { Casilla } from '@/compartido/ui/casilla';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha } from '@/compartido/ui/lista-fichas';
import { quienEs, textoFechas } from '@/funcionalidades/reservas';

import type { LlegadaSinResolver } from '../dominio/cierre';
import { textoNoLlego, textoPlazo } from './textos-cierre';

/** Una reserva, para decir de cuál es cada botón igual. */
export interface DeCual {
  readonly reservaId: string;
  readonly numero: number;
  readonly huesped: string | null;
}
const cual = ({ numero, huesped }: DeCual) => `reserva ${numero}${huesped ? `, ${huesped}` : ''}`;
export const tituloDe = ({
  habitacion,
  ...reserva
}: DeCual & { readonly habitacion: string }): string =>
  `${habitacion ? `${habitacion} · ` : ''}${quienEs({ ...reserva, grupo: null })}`;

export interface ComoMarcar {
  readonly hoy: Fecha;
  /** null: ya no hay días por cerrar, y se marca una sola con su propia pregunta. */
  readonly marcadas: ReadonlySet<string> | null;
  readonly bloqueada: boolean;
  readonly alMarcar: (llegada: LlegadaSinResolver, marcada: boolean) => void;
  readonly alMarcarUna: (reservaId: string, habitacion: string) => void;
  /** La que se está leyendo para preguntar. */
  readonly buscando: string | null;
  readonly enlaceSiLlego: (reserva: DeCual) => ReactNode;
  /** null: no puede ver cuentas. */
  readonly enlaceCuenta: ((reserva: DeCual, alCheckOut: boolean) => ReactNode) | null;
}

/** Quien debía llegar y nadie anotó. Nada viene marcado: sin tocar, queda pendiente. */
export function FichaLlegada({
  llegada,
  ...como
}: ComoMarcar & { readonly llegada: LlegadaSinResolver }) {
  const { reservaId, habitacion, huesped, numero, entrada, salida, noLlego, conSenales } = llegada;
  const { hoy, marcadas, enlaceCuenta } = como;
  const id = useId();
  const estadia = `${textoNoches(diasEntre(entrada, salida))}: ${textoFechas({ entrada, salida }, hoy)}`;
  return (
    <Ficha
      accionDebajo
      titulo={tituloDe(llegada)}
      insignias={
        <>
          {conSenales ? <InsigniaEstado tono="advertencia">Quizá sí llegó</InsigniaEstado> : null}
          {noLlego ? null : <InsigniaEstado tono="neutro">Plazo vencido</InsigniaEstado>}
        </>
      }
      detalles={[
        ...(huesped ? [`Reserva ${numero}`] : []),
        estadia,
        <span key="ayuda" id={`${id}-ayuda`}>
          {conSenales
            ? 'Tiene consumos, pagos desde el día en que debía entrar o un check‑in que se deshizo. '
            : ''}
          {noLlego
            ? textoPlazo(noLlego.hastaCuando, hoy)
            : 'Pasaron más de 7 días y ya no se puede marcar que no llegó. Si se alojó, anótalo.'}
        </span>,
        ...(noLlego && marcadas
          ? [<Marcar key="marcar" {...como} {...{ llegada, marcadas }} ayuda={`${id}-ayuda`} />]
          : []),
      ]}
      accion={
        <>
          {noLlego && !marcadas ? (
            <Boton
              variante="secundario"
              cargando={como.buscando === reservaId}
              aria-label={`No llegó, ${cual(llegada)}`}
              onClick={() => {
                como.alMarcarUna(reservaId, habitacion);
              }}
            >
              No llegó
            </Boton>
          ) : null}
          {como.enlaceSiLlego(llegada)}
          {conSenales && enlaceCuenta ? enlaceCuenta(llegada, false) : null}
        </>
      }
    />
  );
}

function Marcar({
  llegada,
  marcadas,
  bloqueada,
  alMarcar,
  ayuda,
}: Pick<ComoMarcar, 'bloqueada' | 'alMarcar'> & {
  readonly llegada: LlegadaSinResolver;
  readonly marcadas: ReadonlySet<string>;
  readonly ayuda: string;
}) {
  if (!llegada.noLlego) return null;
  const etiqueta = textoNoLlego(llegada.noLlego.penalidad);
  return (
    <Casilla
      className="mt-2 px-0"
      etiqueta={etiqueta}
      aria-label={`${etiqueta}, ${cual(llegada)}`}
      aria-describedby={ayuda}
      checked={marcadas.has(llegada.reservaId)}
      disabled={bloqueada}
      onChange={(evento) => {
        alMarcar(llegada, evento.target.checked);
      }}
    />
  );
}

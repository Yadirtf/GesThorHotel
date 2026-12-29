import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha } from '@/compartido/ui/lista-fichas';

import { type Accion, accionesDe } from '../dominio/cancelacion';
import type { Pregunta } from '../dominio/envio-cancelar';
import { textoPlan } from '../dominio/planes';
import { nombreGrupo } from '../dominio/quien-es';
import type { Estadia, Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { textoCancelada, textoPorCobrar } from './textos-cancelar';

const TEXTO_ACCION: Readonly<Record<Accion, { readonly boton: string; readonly de: string }>> = {
  cancelar: { boton: 'Cancelar reserva', de: ' ' },
  'no-llego': { boton: 'No llegó', de: ', reserva ' },
};

/** Quién es y qué reservó. Dentro de su grupo el nombre sería el mismo en todas: se distinguen por el número. */
function rotulos({ numero, tipo, personas, huesped, grupo }: Reserva, porNumero: boolean) {
  const alguien = huesped ?? (grupo && !porNumero ? nombreGrupo(grupo) : null);
  const elNumero = `Reserva ${numero}`;
  const datos = [tipo, textoPersonas(personas)];
  return {
    nombre: alguien ?? (porNumero ? elNumero : 'Sin datos del huésped'),
    datos: (alguien || !porNumero ? [elNumero, ...datos] : datos).join(' · '),
  };
}

function Acciones({
  reserva,
  nombre,
  alPedir,
}: {
  readonly reserva: Reserva;
  readonly nombre: string;
  readonly alPedir: (pregunta: Pregunta) => void;
}) {
  return accionesDe(reserva.cancelable).map((accion) => (
    <Boton
      key={accion}
      variante="secundario"
      aria-label={`${TEXTO_ACCION[accion].boton}${TEXTO_ACCION[accion].de}${reserva.numero}, ${nombre}`}
      onClick={() => {
        alPedir({ reserva, accion });
      }}
    >
      {TEXTO_ACCION[accion].boton}
    </Boton>
  ));
}

const Insignias = ({
  reserva: { cancelacion, llegada, cierre, salida },
  hoy,
  marca,
}: {
  readonly reserva: Reserva;
  readonly hoy: Fecha;
  readonly marca: ReactNode;
}) =>
  cancelacion ? (
    <InsigniaEstado tono="neutro">{textoCancelada(cancelacion)}</InsigniaEstado>
  ) : (
    <>
      {cierre ? (
        <InsigniaEstado tono="neutro" icono="check">
          Ya salió
        </InsigniaEstado>
      ) : llegada && salida < hoy ? (
        <InsigniaEstado tono="neutro">Sin check-out</InsigniaEstado>
      ) : llegada ? (
        <InsigniaEstado tono="exito" icono="cama">
          Alojado
        </InsigniaEstado>
      ) : null}
      {marca}
    </>
  );

/** Una reserva y lo que hoy se puede hacer con ella. */
export function FichaReserva({
  reserva,
  hoy,
  porNumero,
  fechasDelGrupo,
  marca,
  enlaceGrupo,
  enlaceCheckIn,
  enlaceCuenta,
  enlaceCalendario,
  alPedir,
}: {
  readonly reserva: Reserva;
  readonly hoy: Fecha;
  /** Dentro de su grupo el nombre es el mismo en todas: se distinguen por el número. */
  readonly porNumero: boolean;
  /** Ya dichas arriba: si son las mismas, no se repiten en cada una. */
  readonly fechasDelGrupo: Estadia | null;
  /** Algo que le falta, junto al nombre. */
  readonly marca: ReactNode;
  readonly enlaceGrupo: ReactNode;
  /** null: todavía no llega, o ya no está activa. */
  readonly enlaceCheckIn: ReactNode;
  readonly enlaceCuenta: ReactNode;
  readonly enlaceCalendario: ReactNode;
  readonly alPedir: (pregunta: Pregunta) => void;
}) {
  const { compania, plan, total, cancelacion } = reserva;
  const { nombre, datos } = rotulos(reserva, porNumero);
  const mismasFechas =
    fechasDelGrupo?.entrada === reserva.entrada && fechasDelGrupo.salida === reserva.salida;
  return (
    <Ficha
      titulo={nombre}
      atenuada={cancelacion !== null}
      insignias={<Insignias {...{ reserva, hoy, marca }} />}
      detalles={[
        datos,
        ...(mismasFechas ? [] : [textoEstadia(reserva, hoy)]),
        ...(compania ? [`Empresa: ${compania}`] : []),
        ...(plan ? [`Plan: ${textoPlan(plan)}`] : []),
      ]}
      accion={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end">
          <p className="font-semibold tabular-nums">
            {cancelacion ? textoPorCobrar(cancelacion) : textoDinero(total)}
          </p>
          <div className="flex max-w-full flex-wrap justify-end gap-2 *:max-w-full *:whitespace-normal sm:flex-col sm:items-end">
            {enlaceCheckIn}
            {enlaceGrupo}
            {enlaceCuenta}
            {enlaceCalendario}
            <Acciones {...{ reserva, nombre, alPedir }} />
          </div>
        </div>
      }
    />
  );
}

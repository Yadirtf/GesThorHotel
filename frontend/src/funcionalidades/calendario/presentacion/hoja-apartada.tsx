import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { nombreGrupo, textoFechas } from '@/funcionalidades/reservas';

import type { ApartadaCalendario } from '../dominio/calendario';
import { Datos } from './hoja-estadia';
import { MarcaSituacion } from './leyenda';

type EnlaceGrupo = (grupo: ApartadaCalendario['grupo']) => ReactNode;

interface ApartadaAbierta {
  readonly apartada: ApartadaCalendario;
  /** El de la habitación. */
  readonly numero: string;
}

/** La apartada que se toque en el calendario, y abrirla. */
export function useHojaApartada(hoy: Fecha, enlaceGrupo: EnlaceGrupo) {
  const [abierta, setAbierta] = useState<ApartadaAbierta | null>(null);
  return {
    alVerApartada: (apartada: ApartadaCalendario, { numero }: { readonly numero: string }) => {
      setAbierta({ apartada, numero });
    },
    hojaApartada: (
      <HojaApartada
        {...{ abierta, hoy, enlaceGrupo }}
        alCerrar={() => {
          setAbierta(null);
        }}
      />
    ),
  };
}

/** Para quién se guarda la habitación que se tocó y hasta cuándo. Lo demás se hace desde el grupo. */
function HojaApartada({
  abierta,
  hoy,
  enlaceGrupo,
  alCerrar,
}: {
  readonly abierta: ApartadaAbierta | null;
  readonly hoy: Fecha;
  readonly enlaceGrupo: EnlaceGrupo;
  readonly alCerrar: () => void;
}) {
  return (
    <HojaInferior
      abierto={abierta !== null}
      alCerrar={alCerrar}
      titulo={abierta ? nombreGrupo(abierta.apartada.grupo) : ''}
      centradaEnEscritorio
    >
      {abierta ? (
        <>
          <MarcaSituacion situacion="apartada" />
          <Datos
            datos={[
              ['Habitación', abierta.numero],
              ['Fechas', textoFechas(abierta.apartada, hoy)],
              [
                'Apartada hasta',
                abierta.apartada.hasta === hoy
                  ? 'hoy'
                  : `el ${textoDiaSemana(abierta.apartada.hasta, hoy)}`,
              ],
            ]}
          />
          <p className="text-detalle text-texto-suave">
            Si no confirman, al día siguiente vuelve sola a la venta.
          </p>
          <div className="flex flex-col gap-2">{enlaceGrupo(abierta.apartada.grupo)}</div>
        </>
      ) : null}
    </HojaInferior>
  );
}

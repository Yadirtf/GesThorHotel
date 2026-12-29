import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { TextosElegir } from '@/funcionalidades/huespedes';

import type { HuespedDeReserva } from '../../dominio/borrador';
import { type Preparacion, quienDeshace } from '../../dominio/llegada';
import type { Reserva } from '../../dominio/reserva';
import { SeccionHoja } from '../hoja/seccion-hoja';
import { SeccionHuesped } from '../seccion-huesped';
import { DialogoDeshacer } from './dialogo-deshacer';
import type { EnlacesDeHuesped } from './por-llegar';
import type { CheckIn } from './use-llegada';

/** Ya tiene la llave: su cuenta, quién es si faltó decirlo, y deshacerlo si fue un error. */
export function YaAlojado({
  preparacion: { reserva, version, habitacion, huespedId },
  llegada,
  leidaEn,
  checkIn,
  conPin,
  autoriza,
  sedeId,
  hoy,
  releer,
  alPrestar,
  enlaceCuenta,
  ...enlaces
}: EnlacesDeHuesped & {
  readonly preparacion: Preparacion;
  readonly llegada: NonNullable<Reserva['llegada']>;
  readonly leidaEn: number;
  readonly checkIn: CheckIn;
  readonly conPin: boolean;
  /** Lo deshace aunque ya haya pasado una hora. */
  readonly autoriza: boolean;
  readonly sedeId: string;
  readonly hoy: Fecha;
  readonly releer: () => Promise<void>;
  readonly alPrestar: (prestado: boolean) => void;
  readonly enlaceCuenta: ReactNode;
}) {
  const quien = quienDeshace(reserva, llegada, leidaEn, autoriza);
  const termino = reserva.cierre !== null || reserva.salida < hoy;
  return (
    <div className="space-y-6">
      <Donde
        numero={habitacion.numero}
        impide={quien === 'nadie' ? null : porQueNoDeshace(conPin, quien === 'quien-mira')}
        {...{ reserva, hoy, enlaceCuenta }}
        deshacer={
          quien === 'nadie' ? null : (
            <Deshacer
              {...{ checkIn, reserva }}
              llegadaId={llegada.llegadaId}
              numero={habitacion.numero}
            />
          )
        }
      />
      {huespedId === null && reserva.huesped === null && !termino ? (
        <FaltaElHuesped
          {...enlaces}
          enviando={checkIn.enviando}
          alGuardar={(huesped) =>
            void checkIn.completar(llegada.llegadaId, huesped.huespedId, version)
          }
        />
      ) : null}
      <SeccionHoja
        {...{ huespedId, conPin, alPrestar, releer, ...enlaces }}
        cual={{ sedeId, reservaId: reserva.reservaId, llegadaId: llegada.llegadaId, version }}
      />
    </div>
  );
}

function porQueNoDeshace(conPin: boolean, aTiempo: boolean): string | null {
  if (conPin) return '¿Hay un error? Entra con tu contraseña para deshacer el check-in.';
  return aTiempo ? null : '¿Hay un error? El administrador o el dueño pueden deshacer el check-in.';
}

const ComoVa = ({
  reserva: { cierre, salida },
  hoy,
}: {
  readonly reserva: Reserva;
  readonly hoy: Fecha;
}) =>
  cierre ? (
    <InsigniaEstado tono="neutro" icono="check">
      Ya salió
    </InsigniaEstado>
  ) : salida < hoy ? (
    <InsigniaEstado tono="neutro">Sin check-out</InsigniaEstado>
  ) : (
    <InsigniaEstado tono="exito" icono="cama">
      Alojado
    </InsigniaEstado>
  );

const Donde = ({
  numero,
  enlaceCuenta,
  impide,
  reserva,
  hoy,
  deshacer,
}: {
  readonly numero: string;
  readonly enlaceCuenta: ReactNode;
  /** Por qué no lo puede deshacer; null: puede. */
  readonly impide: string | null;
  readonly reserva: Reserva;
  readonly hoy: Fecha;
  /** null: ya nadie puede. */
  readonly deshacer: ReactNode;
}) => (
  <Tarjeta className="space-y-4">
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong className="font-titulo text-titulo font-semibold tabular-nums">{numero}</strong>
      <ComoVa {...{ reserva, hoy }} />
    </p>
    <div className="flex flex-wrap gap-3 empty:hidden">
      {enlaceCuenta}
      {impide === null ? deshacer : null}
    </div>
    {impide === null ? null : <p className="text-detalle text-texto-suave">{impide}</p>}
  </Tarjeta>
);

/** El botón y su pregunta. */
function Deshacer({ checkIn, ...cual }: Omit<Parameters<typeof DialogoDeshacer>[0], 'alCerrar'>) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton
        variante="fantasma"
        onClick={() => {
          checkIn.olvidar();
          setAbierto(true);
        }}
      >
        Deshacer check-in
      </Boton>
      {abierto ? (
        <DialogoDeshacer
          {...{ checkIn, ...cual }}
          alCerrar={() => {
            setAbierto(false);
          }}
        />
      ) : null}
    </>
  );
}

const SIN_QUE_ANOTAR = () => undefined;
const AL_COMPLETAR: TextosElegir = {
  sinDatos: 'Sin datos del huésped',
  buscar: 'Agregar al huésped',
  alConfirmar: 'Si después los autoriza, agrégalos aquí.',
};

/** Se alojó sin decir quién era. Elegirlo todavía no lo guarda: se ve antes a quién se eligió. */
function FaltaElHuesped({
  enviando,
  alGuardar,
  ...enlaces
}: EnlacesDeHuesped & {
  readonly enviando: boolean;
  readonly alGuardar: (huesped: HuespedDeReserva) => void;
}) {
  const [elegido, setElegido] = useState<{
    readonly huesped: HuespedDeReserva | null;
    readonly sinDatos: boolean;
  }>({ huesped: null, sinDatos: true });
  const { huesped } = elegido;
  return (
    <SeccionHuesped
      {...enlaces}
      titulo="Falta registrar al huésped"
      textos={AL_COMPLETAR}
      elegido={elegido}
      error={undefined}
      alElegir={setElegido}
      alRegistrar={SIN_QUE_ANOTAR}
      pie={
        huesped ? (
          <Boton
            cargando={enviando}
            onClick={() => {
              alGuardar(huesped);
            }}
          >
            {enviando ? 'Guardando…' : 'Guardar'}
          </Boton>
        ) : null
      }
    />
  );
}

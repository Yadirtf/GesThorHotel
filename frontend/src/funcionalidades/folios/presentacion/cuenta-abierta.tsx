import type { ReactNode } from 'react';

import { useMedio } from '@/compartido/ui/use-medio';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { type Reserva, textoFechas } from '@/funcionalidades/reservas';

import { type Folio, sinCuenta } from '../dominio/folio';
import { ACargoDeEmpresa } from './a-cargo-de-empresa';
import { AvisoSalida } from './aviso-salida';
import { Avisos } from './avisos-cuenta';
import { Botones, esAnticipo, hayQueHacer, JuntoAlSaldo } from './botones-cuenta';
import { Contenido } from './contenido-cuenta';
import { Dialogos } from './dialogos-cuenta';
import { EstadoSalida } from './estado-salida';
import { PasarAEmpresa } from './pasar-a-empresa';
import { SeVaHoy } from './se-va-hoy';
import { TarjetaSaldo } from './tarjeta-saldo';
import { useAcciones } from './use-acciones';
import type { Cuenta } from './use-cuenta';
import type { LoDeLaEmpresa } from './use-traslados';

interface PropiedadesCuentaAbierta {
  readonly cuenta: Cuenta;
  /** Lo que de esta cuenta debe una empresa (#101). */
  readonly deEmpresa: LoDeLaEmpresa;
  readonly folio: Folio;
  readonly reserva: Reserva;
  readonly alPedirContrasena: (() => void) | null;
  readonly alAbrirPago: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  /** Deshace un check-out aunque ya haya pasado una hora. */
  readonly supervisaSalidas: boolean;
  readonly enlaceCheckIn: ReactNode;
  readonly enlaceReservas: ReactNode;
}

export function CuentaAbierta(propiedades: PropiedadesCuentaAbierta) {
  const { cuenta, folio, reserva, alPedirContrasena, deEmpresa, puedeAnularPagos } = propiedades;
  const { numero, huesped, tipo } = reserva;
  const alAbrirPago = alPedirContrasena ? null : propiedades.alAbrirPago;
  const acciones = useAcciones(cuenta, folio, alAbrirPago, deEmpresa);
  const anticipo = esAnticipo(reserva);
  const ancha = useMedio('(min-width: 64rem)');
  // Sin nada que hacer, ni la barra ni su espacio.
  const botones = hayQueHacer(propiedades) ? (
    <Botones {...propiedades} acciones={acciones} />
  ) : null;
  return (
    <>
      <EncabezadoPagina
        antetitulo={`Reserva ${numero}`}
        titulo={huesped ? `Cuenta de ${huesped}` : `Cuenta de la reserva ${numero}`}
        descripcion={`${tipo} · ${textoFechas(reserva, reserva.entrada)}${comoTermino(reserva)}`}
      />
      <Avisos {...{ folio, acciones, anticipo }} enlaceReservas={propiedades.enlaceReservas} />
      <AvisoSalida {...{ folio, reserva, acciones }} enlaceReservas={propiedades.enlaceReservas} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--alto-barra)+2rem)] lg:col-start-2 lg:row-start-1">
          {sinCuenta(folio) ? null : (
            <TarjetaSaldo folio={folio}>
              <EstadoSalida {...propiedades} alDeshacer={acciones.abrirReabrir} />
              <JuntoAlSaldo {...propiedades} acciones={acciones} />
              <SeVaHoy {...propiedades} acciones={acciones} />
              <PasarAEmpresa {...propiedades} alPasar={acciones.abrirPasar} />
              {ancha && botones ? (
                <div className="flex flex-col gap-3 *:whitespace-normal">{botones}</div>
              ) : null}
            </TarjetaSaldo>
          )}
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Contenido
            {...propiedades}
            alAnular={acciones.abrirAnular}
            alDividir={acciones.abrirDividir}
          />
          <ACargoDeEmpresa
            {...{ folio, deEmpresa }}
            alDeshacer={puedeAnularPagos ? acciones.abrirDeshacer : null}
          />
          <CuandoSeLeyo cuenta={cuenta} />
        </div>
      </div>
      {ancha || !botones ? null : (
        <BarraAcciones fija className="mx-0 px-0 *:*:flex-1 *:*:py-2 *:*:whitespace-normal">
          {botones}
        </BarraAcciones>
      )}
      <Dialogos
        {...{ acciones, folio, reserva, anticipo }}
        deQuien={`${huesped ?? 'Sin datos del huésped'} · Reserva ${numero}`}
        traslados={deEmpresa.leido}
        autoriza={puedeAnularPagos}
      />
    </>
  );
}

const CuandoSeLeyo = ({ cuenta }: { readonly cuenta: Cuenta }) => (
  <EstadoLectura
    leidoEn={cuenta.lectura?.leidoEn ?? 0}
    fallo={falloDe(cuenta)}
    cargando={cuenta.cargando}
    enPausa={cuenta.enPausa}
    refrescar={cuenta.refrescar}
  />
);

const comoTermino = ({ cancelacion }: Reserva): string =>
  !cancelacion ? '' : cancelacion.motivo === 'no-show' ? ' · No llegó' : ' · Cancelada';

function falloDe({ lectura }: Cuenta): 'sin-conexion' | 'otro' | null {
  if (!lectura?.error) return null;
  return lectura.error === 'sin-conexion' ? 'sin-conexion' : 'otro';
}

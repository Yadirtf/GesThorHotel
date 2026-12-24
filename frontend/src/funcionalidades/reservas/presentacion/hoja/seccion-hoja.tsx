import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { PermisoParaFirma } from '@/funcionalidades/huespedes';

import type { EstadoDeHoja, HojaPorFirmar } from '../../dominio/hoja';
import { ComoVolvio } from './como-volvio';
import { HojaDelHuesped } from './hoja-del-huesped';
import { HojaGuardada } from './hoja-guardada';
import { porQueNoFirma, textoFalloHoja } from './textos-hoja';
import type { CualHoja } from './use-hoja';
import { type PedirFirma, usePedirFirma } from './use-pedir-firma';

export interface PropiedadesSeccionHoja {
  readonly cual: CualHoja;
  readonly huespedId: string | null;
  readonly conPin: boolean;
  /** El equipo pasa a manos del huésped, o vuelve. */
  readonly alPrestar: (prestado: boolean) => void;
  readonly alPendiente: (pendiente: boolean) => void;
  /** Vuelve a leer la reserva: pudo cambiar mientras firmaba. */
  readonly releer: () => Promise<void>;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
}

/** La hoja de llegada, después de entregar la llave (#98). Es opcional: nada de lo que pase aquí impide alojarse. */
export function SeccionHoja(propiedades: PropiedadesSeccionHoja) {
  const { cual, conPin, alPendiente, alPrestar } = propiedades;
  const pedir = usePedirFirma(propiedades);
  const { hoja, abierta, enDuda, ultimo } = pedir;
  // Sigue a lo que se ve: si esta parte desaparece por lo que sea, el equipo deja de estar prestado.
  const prestado = abierta !== null;
  const falta = ultimo === 'firmada' && !hoja.estado?.firmada && !hoja.error;
  const avisar = useEffectEvent(alPrestar);
  useEffect(() => {
    if (!prestado) return;
    avisar(true);
    return () => {
      avisar(false);
    };
  }, [prestado]);
  const sinGuardar = enDuda !== null;
  useEffect(() => {
    if (!sinGuardar) return;
    alPendiente(true);
    return () => {
      alPendiente(false);
    };
  }, [sinGuardar, alPendiente]);
  return (
    <Tarjeta aria-label="Hoja de llegada" className="space-y-4">
      <h2 className="font-titulo text-subtitulo font-semibold">Hoja de llegada</h2>
      <ComoVolvio pedir={pedir} releer={propiedades.releer} />
      {enDuda ? null : hoja.estado?.firmada ? (
        <HojaGuardada
          {...{ cual, conPin }}
          firmada={hoja.estado.firmada}
          reciente={ultimo === 'firmada'}
        />
      ) : hoja.estado && !falta ? (
        <SinFirmar {...propiedades} {...{ pedir }} estado={hoja.estado} />
      ) : hoja.error ? (
        <NoCargo hoja={hoja} />
      ) : (
        <CargandoFichas etiqueta="Cargando la hoja de llegada" cantidad={1} />
      )}
      {abierta ? <EnSusManos {...{ abierta, pedir }} /> : null}
    </Tarjeta>
  );
}

const EnSusManos = ({
  abierta,
  pedir: { guardar, volver },
}: {
  readonly abierta: HojaPorFirmar;
  readonly pedir: PedirFirma;
}) => (
  <HojaDelHuesped
    hoja={abierta.hoja}
    guardar={(firma) => guardar(abierta, firma)}
    alVolver={volver}
  />
);

function NoCargo({ hoja: { error, cargando, releer } }: Pick<PedirFirma, 'hoja'>) {
  return (
    <Aviso tono="advertencia" titulo="No pudimos cargar la hoja de llegada">
      <p>{error ? textoFalloHoja(error).detalle : null}</p>
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={cargando}
        onClick={() => void releer()}
      >
        Reintentar
      </Boton>
    </Aviso>
  );
}

function SinFirmar({
  estado: { impide },
  huespedId,
  conPin,
  pedir: { abrir, abriendo },
  enlaceContacto,
  claseEnlace,
}: PropiedadesSeccionHoja & {
  readonly estado: EstadoDeHoja;
  readonly pedir: PedirFirma;
}) {
  const [pidiendoPermiso, setPidiendoPermiso] = useState(false);
  const porQueNo = impide && porQueNoFirma(impide, conPin);
  if (porQueNo) return <p className="text-texto-suave">{porQueNo}</p>;
  if (impide === 'falta-permiso' && pidiendoPermiso && huespedId) {
    return (
      <PermisoParaFirma
        {...{ huespedId, enlaceContacto, claseEnlace }}
        alSeguirSinFirma={() => {
          setPidiendoPermiso(false);
        }}
        alGuardar={() => {
          setPidiendoPermiso(false);
          void abrir(true);
        }}
      />
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-texto-suave">Es opcional. El huésped firma en este equipo.</p>
      <Boton
        variante="secundario"
        cargando={abriendo}
        onClick={() => {
          if (impide) setPidiendoPermiso(true);
          else void abrir();
        }}
      >
        Pedir la firma
      </Boton>
    </div>
  );
}

import { textoALas, textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { DibujoFirma } from '@/compartido/ui/dibujo-firma';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { hoyEnElHotel } from '../../dominio/estadia';
import type { EstadoDeHoja, FirmaVista } from '../../dominio/hoja';
import { DatosHoja } from './datos-hoja';
import { textoFalloAlVer } from './textos-hoja';
import { type CualHoja, useVerFirma } from './use-hoja';

const cuando = (en: string): string => {
  const instante = new Date(en);
  return `${textoDiaSemana(hoyEnElHotel(instante), hoyEnElHotel())}, a ${textoALas(instante.getTime())}`;
};

/** Ya firmó: cuándo, y verla. */
export function HojaGuardada({
  cual,
  firmada: { en, seVe },
  conPin,
  reciente,
}: {
  readonly cual: CualHoja;
  readonly firmada: NonNullable<EstadoDeHoja['firmada']>;
  readonly conPin: boolean;
  /** Acaba de firmar aquí: el botón que la pedía ya no está, y esto toma el foco. */
  readonly reciente: boolean;
}) {
  const { vista, error, abriendo, ver, ocultar } = useVerFirma(cual);
  const firmo = <p>Firmó en pantalla el {cuando(en)}</p>;
  return (
    <div className="space-y-4">
      {reciente ? <ZonaEnfocada>{firmo}</ZonaEnfocada> : firmo}
      {!seVe ? (
        <p className="text-texto-suave">Retiró su autorización. Su firma no se puede ver.</p>
      ) : conPin ? (
        <p className="text-texto-suave">Para ver la firma, entra con tu contraseña.</p>
      ) : vista ? (
        <Vista vista={vista} alOcultar={ocultar} />
      ) : (
        <div className="space-y-2">
          <Boton variante="secundario" cargando={abriendo} onClick={() => void ver()}>
            {abriendo ? 'Abriendo…' : 'Ver la firma'}
          </Boton>
          <p className="text-detalle text-texto-suave">Queda registrado quién la ve.</p>
        </div>
      )}
      {error ? (
        <ZonaEnfocada>
          <Aviso tono="advertencia" titulo="No pudimos abrir la firma">
            {textoFalloAlVer(error)}
          </Aviso>
        </ZonaEnfocada>
      ) : null}
    </div>
  );
}

const Vista = ({
  vista: { hoja, firma },
  alOcultar,
}: {
  readonly vista: FirmaVista;
  readonly alOcultar: () => void;
}) => (
  <ZonaEnfocada className="space-y-4">
    <DatosHoja hoja={hoja} />
    {firma.tipo === 'trazo' ? (
      <DibujoFirma trazos={firma.trazos} nombre={hoja.huesped} />
    ) : (
      <p>
        Escribió: <strong className="font-semibold break-words">{firma.nombre}</strong>
      </p>
    )}
    <Boton variante="secundario" onClick={alOcultar}>
      Ocultar
    </Boton>
  </ZonaEnfocada>
);

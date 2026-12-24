import type { Fecha } from '@gesthor/dominio';
import { type ReactNode, useEffect } from 'react';

import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { type Apartadas, cuantasApartadas } from '../../dominio/apartadas';
import type { GrupoCompleto } from '../../dominio/grupo';
import { textoFechas } from '../../dominio/textos-reserva';
import { DialogoApartadas } from './dialogo-apartadas';
import { textoHasta, textoTipos, tituloQuedaronApartadas } from './textos-apartadas';
import { useRecienApartadas } from './use-apartar';
import { type CambioDeApartadas, useCambiarApartadas } from './use-cambiar-apartadas';

/** A volverlas reservas. `nombre` dice cuáles, porque puede haber varias. */
export type EnlaceConfirmar = (lote: Apartadas, nombre: string) => ReactNode;

/** Lo que el grupo tiene guardado sin vender: hasta cuándo, y cambiarlo o liberarlo. */
export function LoApartado({
  sedeId,
  grupo: { grupoId, numero, responsable, apartadas },
  hoy,
  conPin,
  enlaceConfirmar,
}: {
  readonly sedeId: string;
  readonly grupo: GrupoCompleto;
  readonly hoy: Fecha;
  /** Con PIN solo se mira: cambiarlo pide la contraseña. */
  readonly conPin: boolean;
  /** null: la empresa que responde está archivada (#246). */
  readonly enlaceConfirmar: EnlaceConfirmar | null;
}) {
  const cambio = useCambiarApartadas(sedeId, grupoId);
  const [recien, cambiarRecien] = useRecienApartadas(sedeId);
  // Al salir de aquí, ya se vio.
  useEffect(
    () => () => {
      cambiarRecien(() => null);
    },
    [cambiarRecien],
  );
  const nuevo = cambio.hecha || cambio.abierta ? undefined : apartadas.find(esEl(recien));
  return (
    <>
      {nuevo ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={tituloQuedaronApartadas(nuevo, hoy)}>
            Después vuelven solas a la venta.
            {responsable
              ? null
              : ` Dale el número ${numero}: con él encontrarás el grupo en la lista.`}
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      <Hecha cambio={cambio} hoy={hoy} />
      {apartadas.length > 0 ? (
        <Lista {...{ apartadas, hoy, conPin, cambio, enlaceConfirmar }} />
      ) : null}
      <DialogoApartadas cambio={cambio} hoy={hoy} />
    </>
  );
}

function Lista({
  apartadas,
  hoy,
  conPin,
  cambio,
  enlaceConfirmar,
}: {
  readonly apartadas: GrupoCompleto['apartadas'];
  readonly hoy: Fecha;
  readonly conPin: boolean;
  readonly cambio: CambioDeApartadas;
  readonly enlaceConfirmar: EnlaceConfirmar | null;
}) {
  return (
    <section aria-labelledby="lo-apartado" className="space-y-3">
      <h2 id="lo-apartado" className="font-titulo text-subtitulo font-semibold">
        Apartadas, sin confirmar
      </h2>
      <ListaFichas etiqueta="Habitaciones apartadas">
        {apartadas.map((lote) => (
          <Ficha
            key={lote.bloqueoId}
            accionDebajo
            titulo={textoTipos(lote)}
            detalles={[
              mayuscula(textoFechas(lote, hoy)),
              <strong key="hasta" className="font-medium text-texto">
                Apartadas {textoHasta(lote.hasta, hoy)}
              </strong>,
            ]}
            accion={
              conPin ? null : (
                <>
                  {enlaceConfirmar?.(lote, `Confirmar: ${textoTipos(lote)}`)}
                  <Acciones lote={lote} cambio={cambio} />
                </>
              )
            }
          />
        ))}
      </ListaFichas>
    </section>
  );
}

const esEl = (bloqueoId: string | null) => (lote: Apartadas) => lote.bloqueoId === bloqueoId;
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

function Acciones({
  lote,
  cambio: { abrir },
}: {
  readonly lote: Apartadas;
  readonly cambio: CambioDeApartadas;
}): ReactNode {
  const cual = textoTipos(lote);
  return (
    <>
      <Boton
        variante="secundario"
        className="max-w-full py-2 whitespace-normal"
        aria-label={`Cambiar hasta cuándo: ${cual}`}
        onClick={() => {
          abrir('plazo', lote);
        }}
      >
        Cambiar hasta cuándo
      </Boton>
      <Boton
        variante="fantasma"
        aria-label={`Liberar ya: ${cual}`}
        onClick={() => {
          abrir('liberar', lote);
        }}
      >
        Liberar ya
      </Boton>
    </>
  );
}

/** Cómo quedó lo que se acaba de cambiar. */
function Hecha({
  cambio: { hecha },
  hoy,
}: {
  readonly cambio: CambioDeApartadas;
  readonly hoy: Fecha;
}) {
  if (!hecha) return null;
  const { accion, lote, hasta } = hecha;
  return (
    <ZonaEnfocada key={`${lote.bloqueoId}${accion}${hasta}`}>
      <Aviso
        tono="exito"
        titulo={
          accion === 'plazo'
            ? `Quedan apartadas ${textoHasta(hasta, hoy)}`
            : `${textoHabitaciones(cuantasApartadas(lote))} de vuelta a la venta`
        }
      />
    </ZonaEnfocada>
  );
}

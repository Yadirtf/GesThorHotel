import { type Fecha, leerFecha } from '@gesthor/dominio';
import { useRef, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  type Apartadas,
  cuantasApartadas,
  type ErrorApartar,
  errorPlazo,
} from '../../dominio/apartadas';
import { textoFechas } from '../../dominio/textos-reserva';
import { CampoHasta } from './campo-hasta';
import { VOLVER_A_USARLA } from '../grupos/textos-grupo';
import { textoFalloApartar, textoTipos } from './textos-apartadas';
import type { CambioDeApartadas } from './use-cambiar-apartadas';

const EMPRESA_ARCHIVADA = {
  titulo: 'La empresa de este grupo ya no está activa. La fecha no cambió',
  detalle: VOLVER_A_USARLA,
};

/** Lo que cambió por debajo: insistir con lo mismo no sirve. */
const sinSalida = (error: ErrorApartar | null): boolean =>
  error?.tipo === 'rechazada' && error.rechazo !== 'plazo';

/** Cambiar hasta cuándo se apartan, o confirmar que se devuelven a la venta. */
export function DialogoApartadas({
  cambio,
  hoy,
}: {
  readonly cambio: CambioDeApartadas;
  readonly hoy: Fecha;
}) {
  const { abierta } = cambio;
  if (!abierta) return null;
  const { accion, lote } = abierta;
  const Contenido = accion === 'plazo' ? CambiarPlazo : Liberar;
  return <Contenido key={`${accion}${lote.bloqueoId}`} {...{ cambio, lote, hoy }} />;
}

interface PropiedadesContenido {
  readonly cambio: CambioDeApartadas;
  readonly lote: Apartadas;
  readonly hoy: Fecha;
}

const queEs = (lote: Apartadas, hoy: Fecha) => `${textoTipos(lote)}, ${textoFechas(lote, hoy)}.`;

function CambiarPlazo({ cambio, lote, hoy }: PropiedadesContenido) {
  const { enviando, error, cerrar, confirmar } = cambio;
  const [hasta, setHasta] = useState<string>(lote.hasta);
  const [revisar, setRevisar] = useState(false);
  const contenido = useRef<HTMLDivElement>(null);
  const cerrado = sinSalida(error?.causa ?? null);
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      bloqueado={enviando}
      titulo="Cambiar hasta cuándo se apartan"
      descripcion={queEs(lote, hoy)}
      acciones={
        <>
          <Boton variante="secundario" disabled={enviando} onClick={cerrar}>
            Volver
          </Boton>
          {cerrado ? null : (
            <Boton
              cargando={enviando}
              onClick={() => {
                const leida = leerFecha(hasta);
                if (leida && errorPlazo(hasta, lote.entrada, hoy) === null) {
                  // Sin cambio no hay nada que guardar.
                  if (leida === lote.hasta && !error) cerrar();
                  else confirmar(leida);
                  return;
                }
                setRevisar(true);
                enfocarPrimerError(contenido.current);
              }}
            >
              {enviando ? 'Guardando…' : 'Guardar la fecha'}
            </Boton>
          )}
        </>
      }
    >
      <div ref={contenido} className="space-y-4">
        <Fallo cambio={cambio} />
        {cerrado ? null : (
          <CampoHasta
            valor={hasta}
            entrada={lote.entrada}
            hoy={hoy}
            error={(revisar && errorPlazo(hasta, lote.entrada, hoy)) || undefined}
            alCambiar={(nueva) => {
              setRevisar(false);
              setHasta(nueva);
            }}
            alSalir={() => {
              setRevisar(true);
            }}
          />
        )}
      </div>
    </Dialogo>
  );
}

function Liberar({ cambio, lote, hoy }: PropiedadesContenido) {
  const { enviando, error, cerrar, confirmar } = cambio;
  const una = cuantasApartadas(lote) === 1;
  const cerrado = sinSalida(error?.causa ?? null);
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      bloqueado={enviando}
      titulo={una ? '¿Liberar esta habitación?' : '¿Liberar estas habitaciones?'}
      descripcion={queEs(lote, hoy)}
      acciones={
        <>
          <Boton variante="secundario" disabled={enviando} onClick={cerrar}>
            Volver
          </Boton>
          {cerrado ? null : (
            <Boton
              variante="peligro"
              cargando={enviando}
              onClick={() => {
                confirmar(lote.hasta);
              }}
            >
              {enviando ? 'Liberando…' : 'Liberar ya'}
            </Boton>
          )}
        </>
      }
    >
      <Fallo cambio={cambio} />
      {cerrado ? null : (
        <p>
          {una ? 'Vuelve' : 'Vuelven'} a la venta de inmediato. Si luego confirman, habrá que ver si
          todavía {una ? 'queda' : 'quedan'}.
        </p>
      )}
    </Dialogo>
  );
}

function Fallo({ cambio: { error } }: Pick<PropiedadesContenido, 'cambio'>) {
  if (!error) return null;
  const { causa, vez } = error;
  const { titulo, detalle } =
    causa.tipo === 'sin-conexion'
      ? { titulo: 'Sin conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' }
      : causa.tipo === 'rechazada' && causa.rechazo === 'compania-archivada'
        ? EMPRESA_ARCHIVADA
        : textoFalloApartar(causa);
  return (
    <ZonaEnfocada key={vez}>
      <Aviso tono="advertencia" titulo={titulo}>
        {detalle}
      </Aviso>
    </ZonaEnfocada>
  );
}

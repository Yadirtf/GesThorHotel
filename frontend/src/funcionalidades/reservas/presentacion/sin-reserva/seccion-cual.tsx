import { type ReactNode, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { RejillaOpciones } from '@/compartido/ui/rejilla-opciones';

import { noOfrecibles } from '../../dominio/cotizacion';
import { seEntregaYa, type TipoParaHoy } from '../../dominio/sin-reserva';
import type { MarcarLimpia } from '../llegada/seccion-habitacion';
import { NoDisponibles } from '../no-hay-habitacion';
import { detalleFallo } from '../textos-precio';
import { gruposDe } from './grupos-de-habitaciones';
import { EstadoElegida } from './estado-elegida';
import { SinLibres } from './sin-libres';
import { detalleFalloLectura } from './textos-recibir';
import type { Recibir } from './use-recibir';

export interface EnlacesDeInventario {
  /** null si no le corresponde: se le dice a quién pedirlo. */
  readonly enlaceHabitaciones: ReactNode;
  readonly enlaceTarifas: ReactNode;
  readonly enlaceLlegadas: ReactNode;
  /** A quienes se van hoy. */
  readonly enlaceSalidas: ReactNode;
}
type Propiedades = EnlacesDeInventario & {
  readonly recibir: Recibir;
  readonly marcarLimpia: MarcarLimpia | null;
};

const TITULO = '¿Qué habitación?';

/** Cuál se le entrega: las listas a la vista, y las que falta limpiar a un toque. */
export function SeccionCual({ recibir, marcarLimpia, ...enlaces }: Propiedades) {
  const { tipos, errores, paraHoy, cotizada, calculando, ultimosTipos } = recibir;
  const [todas, setTodas] = useState(false);
  const comunes = { recibir, marcarLimpia, todas, setTodas, enlaceSalidas: enlaces.enlaceSalidas };
  const error = errores.tipo;
  if (tipos && cotizada) {
    return tipos.length === 0 ? (
      <GrupoCampos titulo={TITULO} error={error}>
        <SinLibres {...enlaces} {...{ recibir, cotizada }} />
      </GrupoCampos>
    ) : (
      <>
        {paraHoy.error ? (
          <Aviso tono="advertencia" titulo="No se pudo actualizar">
            Ves lo último que cargó. Se vuelve a intentar solo.
          </Aviso>
        ) : null}
        <Libres {...comunes} tipos={tipos} />
        <NoDisponibles tipos={noOfrecibles(cotizada)} />
      </>
    );
  }
  // Las que había siguen en su sitio, sin precio ni poder tocarlas: la página no salta con cada noche que se suma.
  if (calculando && ultimosTipos && ultimosTipos.length > 0) {
    return (
      <>
        <p role="status" className="sr-only">
          Buscando qué hay libre
        </p>
        <div inert aria-busy className="opacity-60">
          <Libres {...comunes} tipos={ultimosTipos} />
        </div>
      </>
    );
  }
  return <SinLeer recibir={recibir} />;
}

/** Aún no llegan, o no se pudieron consultar. */
function SinLeer({ recibir }: Pick<Propiedades, 'recibir'>) {
  const { errores, paraHoy, cotizacion } = recibir;
  const { respuesta } = cotizacion;
  const detalle =
    respuesta?.ok === false
      ? detalleFallo(respuesta.error)
      : paraHoy.error
        ? detalleFalloLectura(paraHoy.error)
        : null;
  return (
    <GrupoCampos titulo={TITULO} error={errores.tipo}>
      {detalle ? (
        <Aviso tono="peligro" titulo="No pudimos consultar las habitaciones">
          <p>{detalle}</p>
          <Boton
            variante="secundario"
            className="mt-3"
            cargando={paraHoy.cargando || cotizacion.cargando}
            onClick={() => void recibir.releer()}
          >
            Reintentar
          </Boton>
        </Aviso>
      ) : (
        <CargandoFichas etiqueta="Buscando qué hay libre" cantidad={2} />
      )}
    </GrupoCampos>
  );
}

function Libres({
  recibir,
  tipos,
  todas,
  setTodas,
  ...paraEntregar
}: Pick<Propiedades, 'recibir' | 'marcarLimpia' | 'enlaceSalidas'> & {
  readonly tipos: readonly TipoParaHoy[];
  readonly todas: boolean;
  readonly setTodas: (todas: boolean) => void;
}) {
  const { elegida, perdida, errores, cambiar, paraHoy } = recibir;
  const marcada = recibir.recibido.habitacion?.habitacionId ?? null;
  const faltan = tipos.flatMap((t) => t.habitaciones).filter((h) => !seEntregaYa(h));
  const ningunaLista = faltan.length === tipos.reduce((n, t) => n + t.habitaciones.length, 0);
  const conTodas = todas || ningunaLista;
  const grupos = gruposDe(
    tipos,
    !recibir.calculando,
    (h) => conTodas || seEntregaYa(h) || h.habitacionId === marcada,
  );
  return (
    <div className="space-y-4">
      {perdida ? (
        <Aviso tono="advertencia" titulo={`La ${perdida} no se puede entregar`}>
          No está libre para esas noches o no caben todos. Elige otra.
        </Aviso>
      ) : null}
      {ningunaLista ? (
        <Aviso tono="info" titulo="Ninguna está lista todavía">
          Elige una y pide que la limpien. Aquí verás cuando quede.
        </Aviso>
      ) : null}
      <RejillaOpciones
        titulo={TITULO}
        error={errores.tipo}
        grupos={grupos}
        completa={todas}
        elegida={marcada}
        alElegir={(id) => {
          const cual = tipos.flatMap((t) => t.habitaciones).find((h) => h.habitacionId === id);
          if (!cual) return;
          const { habitacionId, numero, tipoId } = cual;
          cambiar({ habitacion: { habitacionId, numero }, tipoId, delCalendario: false });
        }}
      />
      <EstadoElegida {...paraEntregar} elegida={elegida} releer={paraHoy.releer} />
      {!ningunaLista && faltan.length > 0 ? (
        <VerLasDemas {...{ todas, setTodas }} cuantas={faltan.length} />
      ) : null}
    </div>
  );
}

const VerLasDemas = ({
  cuantas,
  todas,
  setTodas,
}: {
  readonly cuantas: number;
  readonly todas: boolean;
  readonly setTodas: (todas: boolean) => void;
}) => (
  <Boton
    variante="fantasma"
    className="h-auto max-w-full whitespace-normal"
    aria-expanded={todas}
    onClick={() => {
      setTodas(!todas);
    }}
  >
    {todas
      ? 'Ocultar las que no están listas'
      : cuantas === 1
        ? 'Ver 1 que no está lista'
        : `Ver ${String(cuantas)} que no están listas`}
  </Boton>
);

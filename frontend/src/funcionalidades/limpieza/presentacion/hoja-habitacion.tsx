import { useEffect, useRef } from 'react';

import type { Permiso } from '@/compartido/dominio/roles';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';

import { accionesDe, type CambioEstado, type HabitacionTablero } from '../dominio/estado-limpieza';
import { MarcaEstado } from './ficha-limpieza';
import { ASPECTO } from './textos-limpieza';

/** Un segundo toque apurado sobre la ficha caería en el botón que acaba de aparecer. */
const TOQUE_EN_CAMINO_MS = 300;

export function HojaHabitacion({
  vista,
  actual,
  permisos,
  alVerDeNuevo,
  alCerrar,
  alElegir,
}: {
  /** Como estaba al abrirla; null si no hay ninguna abierta. */
  readonly vista: HabitacionTablero | null;
  /** Como está ahora; null si ya no está en el inventario. */
  readonly actual: HabitacionTablero | null;
  readonly permisos: readonly Permiso[];
  readonly alVerDeNuevo: (habitacion: HabitacionTablero) => void;
  readonly alCerrar: () => void;
  readonly alElegir: (cambio: CambioEstado) => void;
}) {
  return (
    <HojaInferior
      abierto={vista !== null}
      alCerrar={alCerrar}
      titulo={`Habitación ${vista?.numero ?? ''}`}
      centradaEnEscritorio
    >
      {!vista ? null : !actual ? (
        <Aviso tono="advertencia" titulo={`La ${vista.numero} ya no está en el inventario.`} />
      ) : actual.estado !== vista.estado ? (
        <Aviso
          tono="advertencia"
          titulo={`Otra persona la cambió: ahora está ${ASPECTO[actual.estado].enFrase}.`}
        >
          <Boton
            variante="secundario"
            className="mt-3"
            onClick={() => {
              alVerDeNuevo(actual);
            }}
          >
            Ver opciones
          </Boton>
        </Aviso>
      ) : (
        <Opciones key={vista.estado} habitacion={vista} permisos={permisos} alElegir={alElegir} />
      )}
    </HojaInferior>
  );
}

function Opciones({
  habitacion: { habitacionId, numero, estado },
  permisos,
  alElegir,
}: {
  readonly habitacion: HabitacionTablero;
  readonly permisos: readonly Permiso[];
  readonly alElegir: (cambio: CambioEstado) => void;
}) {
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, []);
  const acciones = accionesDe(estado, permisos);
  return (
    <>
      <MarcaEstado estado={estado} />
      {estado === 'fuera-de-servicio' ? (
        <p className="text-texto-suave">
          Hoy no se vende. Desde mañana se siguen recibiendo reservas. Si el arreglo va a tardar,
          avísale al administrador.
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        {acciones.map(({ texto, nuevo }, i) => (
          <Boton
            key={nuevo}
            variante={i === 0 ? 'primario' : 'secundario'}
            onClick={() => {
              if (performance.now() - aparecio.current < TOQUE_EN_CAMINO_MS) return;
              alElegir({ habitacionId, numero, antes: estado, nuevo });
            }}
          >
            {texto}
          </Boton>
        ))}
      </div>
    </>
  );
}

import { useEffect, useId } from 'react';

import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { MisTareas, Tarea } from '../dominio/reparto';
import { type GrupoPiso, porPiso } from '../dominio/tablero';
import { AvisoMarcas } from './aviso-marcas';
import { FilaTarea, type MarcasDeFila } from './fila-tarea';
import { ANTES_DE_IRTE, tituloFaltaEnviar } from './textos-envio';
import type { Marcado } from './use-marcar';
import { useTardaEnEnviar } from './use-tarda-en-enviar';
import { idsDe, volverA } from './use-trabajo-limpieza';

/** Las de una persona, por piso y sin cambiar de lugar al marcarlas: un toque y queda limpia, con señal o sin ella. */
export function ListaMisTareas({
  datos,
  marcado,
  alPendiente,
}: {
  /** Como está en la API, si se pudo leer; `marcado.lista` es como la ve quien limpia. */
  readonly datos: MisTareas | null;
  readonly marcado: Marcado;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const { lista, pendientes, faltan, sinGuardar, guardando, corte } = marcado;
  const pendiente = sinGuardar.length > 0 || guardando !== null;
  useEffect(() => {
    alPendiente(pendiente);
  }, [alPendiente, pendiente]);
  const marcas = {
    guardando: idsDe(guardando ? [guardando] : []),
    sinGuardar: idsDe(sinGuardar),
    porEnviar: new Set(pendientes.map((m) => m.habitacionId)),
    hayCorte: corte !== null,
  };
  return (
    <div className="space-y-6">
      <NadaPorLimpiar tareas={lista.tareas} faltan={faltan} hayCorte={corte !== null} />
      {porPiso({ pisos: lista.pisos, habitaciones: lista.tareas }).map((piso) => (
        <PisoPropio
          key={piso.pisoId ?? 'sin-piso'}
          piso={piso}
          marcas={marcas}
          alTerminar={({ habitacionId, numero }) => {
            const cambio = { habitacionId, numero, antes: 'sucia', nuevo: 'limpia' } as const;
            // El botón se va al marcarla: el foco se queda en la habitación.
            volverA(cambio);
            marcado.marcar(cambio);
          }}
        />
      ))}
      <AvisoMarcas
        marcado={marcado}
        datos={datos}
        alReintentar={() => {
          volverA(sinGuardar[0]);
          void marcado.reintentar();
        }}
        alDeshacer={(cambio) => {
          volverA(cambio);
          marcado.deshacer(cambio);
        }}
        alCerrar={() => {
          const { ultimo, rechazadas } = marcado;
          const contada = rechazadas.length === 1 ? rechazadas[0] : undefined;
          // Si queda otro aviso, el foco sigue en su botón.
          if (rechazadas.length < 2) {
            volverA(
              sinGuardar[0] ?? contada ?? (ultimo && 'cambio' in ultimo ? ultimo.cambio : null),
            );
          }
          marcado.cerrar();
        }}
      />
    </div>
  );
}

/** Aún no le toca nada, o ya terminó. Si falta enviar algo, que no se vaya sin saberlo. */
function NadaPorLimpiar({
  tareas,
  faltan,
  hayCorte,
}: Pick<MisTareas, 'tareas'> & { readonly faltan: number; readonly hayCorte: boolean }) {
  const tarda = useTardaEnEnviar(faltan > 0);
  if (tareas.some((t) => t.estado === 'sucia')) return null;
  if (faltan > 0 && (tarda || hayCorte)) {
    return (
      <EstadoVacio
        icono="reloj"
        titulo={tituloFaltaEnviar(faltan)}
        descripcion={ANTES_DE_IRTE}
        className="py-8"
      />
    );
  }
  const ninguna = tareas.length === 0;
  return (
    <EstadoVacio
      icono="check"
      titulo={ninguna ? 'Aún no tienes habitaciones hoy' : 'Terminaste por ahora'}
      descripcion={
        ninguna
          ? 'Cuando te asignen, aparecen aquí solas.'
          : 'Si te asignan otra, aparece aquí sola.'
      }
      className="py-8"
    />
  );
}

function PisoPropio({
  piso: { nombre, habitaciones },
  marcas,
  alTerminar,
}: {
  readonly piso: GrupoPiso<Tarea>;
  readonly marcas: MarcasDeFila;
  readonly alTerminar: (tarea: Tarea) => void;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-titulo text-subtitulo font-semibold break-words">
        {nombre}
      </h2>
      <ul className="space-y-3">
        {habitaciones.map((tarea) => (
          <FilaTarea
            key={tarea.habitacionId}
            tarea={tarea}
            marcas={marcas}
            alTerminar={alTerminar}
          />
        ))}
      </ul>
    </section>
  );
}

import { useEffect, useId } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { useToqueDeliberado } from '@/compartido/ui/use-toque-deliberado';

import type { MisTareas, Tarea } from '../dominio/reparto';
import { type GrupoPiso, porPiso } from '../dominio/tablero';
import { AvisoCambio } from './aviso-cambio';
import { idFicha, MarcaEstado } from './ficha-limpieza';
import { textoSituacion } from './textos-reparto';
import { type DestinoCambios, useCambiarEstado } from './use-cambiar-estado';
import { idsDe, type Marcas, volverA } from './use-trabajo-limpieza';

const ESPERA_MS = 300;

/** Las de una persona, por piso y sin cambiar de lugar al marcarlas: un toque y queda limpia. */
export function ListaMisTareas({
  datos,
  destino,
  refrescar,
  alPendiente,
}: {
  readonly datos: MisTareas;
  readonly destino: DestinoCambios;
  readonly refrescar: () => Promise<void>;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const cambios = useCambiarEstado(destino, refrescar);
  const { enCurso, fallidos, ultimo } = cambios;
  const pendiente = enCurso.length + fallidos.length > 0;
  useEffect(() => {
    alPendiente(pendiente);
  }, [alPendiente, pendiente]);
  const marcas = { guardando: idsDe(enCurso), sinGuardar: idsDe(fallidos) };
  const pisos = porPiso({ pisos: datos.pisos, habitaciones: datos.tareas });
  return (
    <div className="space-y-6">
      <NadaPorLimpiar tareas={datos.tareas} />
      {pisos.map((piso) => (
        <PisoPropio
          key={piso.pisoId ?? 'sin-piso'}
          piso={piso}
          marcas={marcas}
          alTerminar={({ habitacionId, numero }) => {
            const cambio = { habitacionId, numero, antes: 'sucia', nuevo: 'limpia' } as const;
            // El botón se va al marcarla: el foco se queda en la habitación.
            volverA(cambio);
            cambios.cambiar(cambio);
          }}
        />
      ))}
      <AvisoCambio
        cambios={cambios}
        puedeDeshacer={() => true}
        alReintentar={(pendientes) => {
          volverA(pendientes[0]);
          for (const cambio of pendientes) cambios.cambiar(cambio);
        }}
        alDeshacer={(cambio) => {
          volverA(cambio);
          cambios.deshacer(cambio);
        }}
        alCerrar={() => {
          volverA(fallidos[0] ?? (ultimo && 'cambio' in ultimo ? ultimo.cambio : undefined));
          cambios.cerrar();
        }}
      />
    </div>
  );
}

/** Aún no le toca nada, o ya terminó. */
function NadaPorLimpiar({ tareas }: Pick<MisTareas, 'tareas'>) {
  if (tareas.some((t) => t.estado === 'sucia')) return null;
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
  readonly marcas: Marcas;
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
            guardando={marcas.guardando.has(tarea.habitacionId)}
            sinGuardar={marcas.sinGuardar.has(tarea.habitacionId)}
            alTerminar={alTerminar}
          />
        ))}
      </ul>
    </section>
  );
}

function FilaTarea({
  tarea,
  guardando,
  sinGuardar,
  alTerminar,
}: {
  readonly tarea: Tarea;
  readonly guardando: boolean;
  readonly sinGuardar: boolean;
  readonly alTerminar: (tarea: Tarea) => void;
}) {
  const { habitacionId, numero, estado } = tarea;
  const situacion = textoSituacion(tarea);
  const siEsDeliberado = useToqueDeliberado(estado, ESPERA_MS);
  const falta = estado === 'sucia';
  return (
    <li
      id={idFicha(habitacionId)}
      tabIndex={-1}
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-tarjeta border border-borde p-4',
        falta ? 'bg-superficie shadow-reposo' : 'bg-superficie-alterna',
      )}
    >
      <div className="min-w-0 flex-1 basis-32">
        <p className="text-subtitulo font-semibold break-words tabular-nums">{numero}</p>
        {situacion && falta ? <p className="text-detalle text-texto-suave">{situacion}</p> : null}
        {sinGuardar ? (
          <p className="text-detalle font-semibold text-peligro-texto">Sin guardar</p>
        ) : null}
      </div>
      {falta ? (
        <Boton
          className="flex-1 basis-40 sm:flex-none"
          cargando={guardando}
          aria-label={guardando ? `Guardando la ${numero}` : `La ${numero} ya está limpia`}
          onClick={() => {
            siEsDeliberado(() => {
              alTerminar(tarea);
            });
          }}
        >
          {guardando ? 'Guardando…' : 'Ya está limpia'}
        </Boton>
      ) : (
        <MarcaEstado estado={estado} />
      )}
    </li>
  );
}

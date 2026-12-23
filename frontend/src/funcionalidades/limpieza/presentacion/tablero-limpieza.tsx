import type { AccesoListo } from '@/funcionalidades/acceso';

import { puedeDejar, type Tablero } from '../dominio/estado-limpieza';
import { contar, type Filtros, porPiso, visibles } from '../dominio/tablero';
import { AvisoCambio } from './aviso-cambio';
import { FiltrosLimpieza } from './filtros-limpieza';
import { HojaHabitacion } from './hoja-habitacion';
import { PisoLimpieza } from './piso-limpieza';
import { SinCoincidencias } from './sin-coincidencias';
import { type Buscada, useIrALaBuscada } from './use-ir-a-la-buscada';
import { useTrabajoLimpieza } from './use-trabajo-limpieza';

export interface PropiedadesTableroLimpieza {
  readonly sede: AccesoListo['sede'];
  readonly tablero: Tablero;
  readonly filtros: Filtros;
  readonly alFiltrar: (filtros: Filtros) => void;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly refrescar: () => Promise<void>;
  readonly buscada: Buscada | null;
  readonly quienLimpia: (habitacionId: string) => string | undefined;
}

export function TableroLimpieza({
  sede: { sedeId, permisos },
  tablero,
  filtros: { estado, piso },
  buscada,
  quienLimpia,
  ...resto
}: PropiedadesTableroLimpieza) {
  const trabajo = useTrabajoLimpieza({ sedeId, ...resto });
  useIrALaBuscada(buscada);
  const { abierta, retenidas, cambios, marcas } = trabajo;
  const pisos = porPiso(tablero);
  // Un piso que ya no existe, o de otra sede, no filtra nada.
  const elegido = pisos.find(({ pisoId }) => pisoId !== null && pisoId === piso);
  const enVista = elegido ? [elegido] : pisos;
  const conFichas = enVista
    .map((grupo) => ({ grupo, fichas: visibles(grupo.habitaciones, estado, retenidas) }))
    .filter(({ fichas }) => fichas.length > 0);
  const verTodas = () => {
    trabajo.filtrar(elegido && piso ? { piso } : {});
    // El botón desaparece: el foco pasa a «Todas».
    document.querySelector<HTMLElement>('main input[value="todas"]')?.focus();
  };

  return (
    <div className="space-y-6">
      <FiltrosLimpieza
        filtros={{ ...(estado ? { estado } : {}), ...(elegido && piso ? { piso } : {}) }}
        cuentas={contar(enVista.flatMap(({ habitaciones }) => habitaciones))}
        pisos={pisos}
        alCambiar={trabajo.filtrar}
      />
      {conFichas.map(({ grupo, fichas }) => (
        <PisoLimpieza
          key={grupo.pisoId ?? 'sin-piso'}
          piso={grupo}
          fichas={fichas}
          marcas={marcas}
          quienLimpia={quienLimpia}
          alAbrir={trabajo.abrir}
        />
      ))}
      {conFichas.length === 0 && estado ? (
        <SinCoincidencias estado={estado} piso={elegido?.nombre} alVerTodas={verTodas} />
      ) : null}
      <HojaHabitacion
        vista={abierta}
        actual={tablero.habitaciones.find((h) => h.habitacionId === abierta?.habitacionId) ?? null}
        permisos={permisos}
        alVerDeNuevo={trabajo.abrir}
        alCerrar={trabajo.cerrarHoja}
        alElegir={trabajo.guardar}
      />
      <AvisoCambio
        cambios={cambios}
        puedeDeshacer={({ antes }) => puedeDejar(antes, permisos)}
        alReintentar={trabajo.reintentar}
        alDeshacer={trabajo.deshacer}
        alCerrar={trabajo.cerrarAviso}
      />
    </div>
  );
}

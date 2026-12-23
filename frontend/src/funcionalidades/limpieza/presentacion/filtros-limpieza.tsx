import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { FiltroFichas } from '@/compartido/ui/filtro-fichas';

import { ESTADOS, type EstadoLimpieza } from '../dominio/estado-limpieza';
import type { Cuentas, Filtros, GrupoPiso } from '../dominio/tablero';
import { ASPECTO } from './textos-limpieza';

/** Con uno o dos pisos se ven de una vez: elegir sobraría. */
const PISOS_PARA_ELEGIR = 3;
const TODAS = 'todas';

/** El resumen del día es a la vez el filtro: cuántas hay de cada una, y tocarla las muestra. */
export function FiltrosLimpieza({
  filtros: { estado, piso },
  cuentas,
  pisos,
  alCambiar,
}: {
  readonly filtros: { readonly estado?: EstadoLimpieza; readonly piso?: string | undefined };
  readonly cuentas: Cuentas;
  readonly pisos: readonly GrupoPiso[];
  readonly alCambiar: (filtros: Filtros) => void;
}) {
  const conPiso = pisos.flatMap(({ pisoId, nombre }) =>
    pisoId ? [{ valor: pisoId, texto: nombre }] : [],
  );
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <FiltroFichas
        etiqueta="Ver las habitaciones"
        opciones={[
          { valor: TODAS, texto: 'Todas', cantidad: cuentas.todas },
          ...ESTADOS.map((e) => ({ valor: e, texto: ASPECTO[e].varias, cantidad: cuentas[e] })),
        ]}
        elegida={estado ?? TODAS}
        alElegir={(valor) => {
          const nuevo = ESTADOS.find((e) => e === valor);
          alCambiar({ ...(piso ? { piso } : {}), ...(nuevo ? { estado: nuevo } : {}) });
        }}
      />
      {conPiso.length >= PISOS_PARA_ELEGIR ? (
        <CampoSeleccion
          etiqueta="Piso"
          indicacion="Todos los pisos"
          opciones={conPiso}
          value={piso ?? ''}
          className="sm:w-56"
          onChange={({ target: { value } }) => {
            alCambiar({ ...(estado ? { estado } : {}), ...(value ? { piso: value } : {}) });
          }}
        />
      ) : null}
    </div>
  );
}

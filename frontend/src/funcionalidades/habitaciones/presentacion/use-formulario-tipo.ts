import { useState } from 'react';

import type { Amenidad, ClaseCama, DatosTipo, TipoHabitacion } from '../dominio/inventario';
import { conCamas, personasEn, PUNTOS_DE_PARTIDA } from '../dominio/tipos';

const SUGERIDOS: ReadonlySet<string> = new Set(['', ...PUNTOS_DE_PARTIDA.map((p) => p.nombre)]);

/** Lo que se va llenando de un tipo. La capacidad sigue a las camas hasta que la persona la corrige. */
export function useFormularioTipo(previo: TipoHabitacion | null, nombreInicial = '') {
  const [nombre, setNombre] = useState(previo?.nombre ?? nombreInicial);
  const [camas, setCamas] = useState(previo?.camas ?? {});
  const [corregida, setCorregida] = useState<number | null>(
    previo && previo.capacidad !== personasEn(previo.camas) ? previo.capacidad : null,
  );
  const [amenidades, setAmenidades] = useState<readonly Amenidad[]>(previo?.amenidades ?? []);
  const datos: DatosTipo = { nombre, camas, capacidad: corregida ?? personasEn(camas), amenidades };
  // Se compara con el comienzo: deshacer a mano un cambio ya no es un cambio.
  const [alComenzar] = useState(() => JSON.stringify(datos));
  return {
    datos,
    cambio: JSON.stringify(datos) !== alComenzar,
    setNombre,
    setCapacidad: setCorregida,
    /** Pone sus camas; el nombre solo si no se escribió uno propio. */
    partirDe: (punto: (typeof PUNTOS_DE_PARTIDA)[number]) => {
      if (SUGERIDOS.has(nombre.trim())) setNombre(punto.nombre);
      setCamas(punto.camas);
      setCorregida(null);
    },
    ponerCamas: (clase: ClaseCama, cantidad: number) => {
      setCamas((previas) => conCamas(previas, clase, cantidad));
    },
    alternar: (amenidad: Amenidad) => {
      setAmenidades((previas) =>
        previas.includes(amenidad) ? previas.filter((a) => a !== amenidad) : [...previas, amenidad],
      );
    },
  };
}

export type FormularioTipoVivo = ReturnType<typeof useFormularioTipo>;

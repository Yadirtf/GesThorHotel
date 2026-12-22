import type { Dinero } from '@gesthor/dominio';

import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { Contador } from '@/compartido/ui/contador';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import type { PrecioNoche } from '../dominio/precio-por-personas';
import { cubreEscrito, leerEscrito } from '../dominio/precios-escritos';
import type { Campos, PrecioEscrito } from '../dominio/tarifas';
import { VistaPreviaPrecio } from './vista-previa-precio';

interface PropiedadesPanel {
  readonly nombre: string;
  /** El del precio principal: los demás campos del tipo cuelgan de él. */
  readonly campo: string;
  readonly escrito: PrecioEscrito;
  /** En una temporada, lo que rige sin ella; undefined al poner el precio normal. */
  readonly normal: PrecioNoche | null | undefined;
  readonly errores: Campos;
  readonly alCambiar: (cambio: Partial<PrecioEscrito>, campos: readonly string[]) => void;
  readonly alSalir: (campos: readonly string[]) => void;
}

/** Lo que se cobra normalmente o, si no hay con qué comparar, qué pasa al dejarlo vacío. */
function ayudaDe(normal: Dinero | null | undefined, salida: string, vacio: string | false) {
  if (normal) return { ayuda: `Normal: ${textoDinero(normal)}.${salida}` };
  return vacio ? { ayuda: vacio } : {};
}

/** Los dos montos que cambian el precio. */
function Montos({
  campo,
  escrito,
  normal,
  errores,
  alCambiar,
  alSalir,
}: Omit<PropiedadesPanel, 'nombre'>) {
  const personas = cubreEscrito(escrito);
  const caben = escrito.capacidad;
  const { una: normalUna, adicional: normalAdicional } = normal?.porPersonas ?? {};
  const monto = (clave: 'una' | 'adicional') => ({
    cifras: escrito[clave],
    error: errores[`${campo}.${clave}`],
    alCambiar: (cifras: string) => {
      alCambiar({ [clave]: cifras }, [`${campo}.${clave}`, campo]);
    },
    onBlur: () => {
      if (escrito[clave]) alSalir([`${campo}.${clave}`]);
    },
  });
  return (
    <FilaCampos>
      {personas > 1 ? (
        <CampoDinero
          etiqueta="Si entra una sola persona"
          {...ayudaDe(normalUna, '', caben > 2 && `Vacío: paga lo mismo que ${personas}.`)}
          {...monto('una')}
        />
      ) : null}
      {caben > 2 ? (
        <CampoDinero
          etiqueta="Por cada persona adicional"
          {...ayudaDe(
            normalAdicional?.precio,
            ' Con 0 no se cobra.',
            personas > 1 && 'Vacío: no se cobra más.',
          )}
          {...monto('adicional')}
        />
      ) : null}
    </FilaCampos>
  );
}

/** Cuánto cambia el precio si entra una sola persona o más de las incluidas. Solo pide lo que cabe en el tipo. */
export function PanelPersonas({ nombre, ...resto }: PropiedadesPanel) {
  const { campo, escrito, normal, errores, alCambiar } = resto;
  const caben = escrito.capacidad;
  return (
    <div className="rounded-control bg-superficie-alterna p-4">
      <GrupoCampos
        titulo={`${nombre} según las personas`}
        tituloOculto
        error={errores[`${campo}.incluidas`]}
        className="space-y-4"
      >
        {caben > 2 ? (
          <Contador
            etiqueta="Personas que cubre el precio"
            cantidad={cubreEscrito(escrito)}
            minimo={1}
            maximo={caben - 1}
            alCambiar={(incluidas) => {
              alCambiar({ incluidas }, [`${campo}.incluidas`, `${campo}.una`]);
            }}
          />
        ) : null}
        <Montos {...resto} />
        <VistaPreviaPrecio
          nombre={nombre}
          capacidad={caben}
          leido={leerEscrito(escrito)}
          normal={escrito.precio === '' ? normal : undefined}
        />
      </GrupoCampos>
    </div>
  );
}

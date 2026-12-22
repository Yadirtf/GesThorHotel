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
  const antes = (monto: PrecioNoche['precio'] | null | undefined) =>
    monto ? `Normal: ${textoDinero(monto)}. ` : '';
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
          ayuda={`${antes(normal?.porPersonas?.una)}Vacío: paga lo mismo que ${personas}.`}
          {...monto('una')}
        />
      ) : null}
      {escrito.capacidad > 2 ? (
        <CampoDinero
          etiqueta="Por cada persona adicional"
          ayuda={`${antes(normal?.porPersonas?.adicional?.precio)}Vacío: no se cobra más.`}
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
        error={errores[`${campo}.incluidas`]}
        className="space-y-4"
      >
        {caben > 2 ? (
          <Contador
            etiqueta="Personas incluidas en ese precio"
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

import { useId } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { Casilla } from '@/compartido/ui/casilla';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { AyudaCampo } from '@/compartido/ui/partes-campo';

import { ajustarACapacidad } from '../dominio/precio-por-personas';
import { cubreEscrito, leerEscrito } from '../dominio/precios-escritos';
import {
  campoPrecio,
  type Campos,
  type PrecioDeTipo,
  type PrecioEscrito,
  type Tipo,
} from '../dominio/tarifas';
import { PanelPersonas } from './panel-personas';
import { paraCuantas } from './textos-personas';

export interface PropiedadesCampoPrecioTipo {
  readonly tipo: Tipo;
  readonly escrito: PrecioEscrito;
  readonly errores: Campos;
  /** En una temporada, el precio normal del tipo (null si no tiene); undefined al poner el normal. */
  readonly normal?: PrecioDeTipo | null | undefined;
  readonly alCambiar: (cambio: Partial<PrecioEscrito>, campos: readonly string[]) => void;
  readonly alSalir: (campos: readonly string[]) => void;
}

function ayudaNormal({ normal, tipo }: Pick<PropiedadesCampoPrecioTipo, 'normal' | 'tipo'>) {
  if (normal === undefined) return {};
  if (!normal) return { ayuda: 'Aún sin precio normal' };
  const { precio } = ajustarACapacidad(normal, tipo.capacidad);
  return { ayuda: `Normal: ${textoDinero(precio)}${paraCuantas(normal, tipo.capacidad)}` };
}

/** Volver a fijo no borra nada, pero conviene ver en cuánto queda antes de guardar. */
function avisoFijo(escrito: PrecioEscrito): string {
  if (escrito.segunPersonas || (escrito.una === '' && escrito.adicional === '')) return '';
  const { noche } = leerEscrito(escrito);
  return noche
    ? `Quedará en ${textoDinero(noche.precio)} sin importar cuántas personas entren.`
    : '';
}

/** El precio de un tipo: un solo campo para quien cobra fijo y, a un toque, lo que cambia según las personas. */
export function CampoPrecioTipo({
  tipo,
  escrito,
  errores,
  normal,
  alCambiar,
  alSalir,
}: PropiedadesCampoPrecioTipo) {
  const id = useId();
  const { nombre, capacidad } = tipo;
  const campo = campoPrecio(tipo.tipoId);
  const { segunPersonas } = escrito;
  const suyos = [campo, `${campo}.una`, `${campo}.adicional`, `${campo}.incluidas`];
  const cubre = textoPersonas(cubreEscrito(escrito));
  return (
    <li className="@container space-y-3 py-5 first:pt-0 last:pb-0">
      <div className="grid gap-x-5 gap-y-2 @md:grid-cols-2">
        <CampoDinero
          etiqueta={segunPersonas ? `${nombre}, para ${cubre}` : nombre}
          {...ayudaNormal({ normal, tipo })}
          cifras={escrito.precio}
          error={errores[campo]}
          alCambiar={(precio) => {
            alCambiar({ precio }, [campo, `${campo}.una`]);
          }}
          onBlur={() => {
            // Lo de las personas viene después: no se reclama antes de llegar.
            if (escrito.precio) alSalir([campo, ...(escrito.una ? [`${campo}.una`] : [])]);
          }}
        />
        {capacidad > 1 ? (
          <div className="@md:pt-7">
            <Casilla
              etiqueta="Cambia según las personas"
              aria-label={`Cambia según las personas, ${nombre}`}
              checked={segunPersonas}
              onChange={(e) => {
                alCambiar({ segunPersonas: e.target.checked }, suyos);
              }}
            />
            <AyudaCampo id={`${id}-fijo`} viva>
              {avisoFijo(escrito)}
            </AyudaCampo>
          </div>
        ) : null}
      </div>
      {segunPersonas ? (
        <PanelPersonas
          nombre={nombre}
          campo={campo}
          escrito={escrito}
          normal={normal && ajustarACapacidad(normal, capacidad)}
          errores={errores}
          alCambiar={alCambiar}
          alSalir={alSalir}
        />
      ) : null}
    </li>
  );
}

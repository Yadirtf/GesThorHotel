import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import type { Piso } from '../dominio/inventario';
import type { ErroresAgregar } from './errores-agregar';
import { type AgregarVivo, PISO_NUEVO, SIN_PISO } from './use-agregar';

/** Pone el valor y borra los errores de los campos que se están corrigiendo. */
export type AlCambiar = (
  poner: (texto: string) => void,
  ...campos: readonly (keyof ErroresAgregar)[]
) => (evento: { readonly target: { readonly value: string } }) => void;

export interface PropiedadesCamposAgregar {
  readonly vivo: AgregarVivo;
  readonly errores: ErroresAgregar;
  readonly alCambiar: AlCambiar;
}

export function CamposLugar({
  pisos,
  vivo,
  errores,
  alCambiar,
}: PropiedadesCamposAgregar & { readonly pisos: readonly Piso[] }) {
  return (
    <FilaCampos>
      <CampoSeleccion
        etiqueta="Piso"
        indicacion="Elige el piso"
        opciones={[
          ...pisos.map((p) => ({ valor: p.pisoId, texto: p.nombre })),
          { valor: PISO_NUEVO, texto: 'Un piso nuevo' },
          { valor: SIN_PISO, texto: 'Sin piso (cabañas, casas)' },
        ]}
        aria-required
        value={vivo.piso}
        error={errores.piso}
        onChange={alCambiar(vivo.setPiso, 'piso', 'nombrePiso', 'desde')}
      />
      {vivo.piso === PISO_NUEVO ? (
        <Campo
          etiqueta="Nombre del piso"
          autoComplete="off"
          maxLength={40}
          aria-required
          value={vivo.nombrePiso}
          error={errores.nombrePiso}
          onChange={alCambiar(vivo.setNombrePiso, 'nombrePiso')}
        />
      ) : null}
    </FilaCampos>
  );
}

export function CamposRango({
  vivo,
  errores,
  alCambiar,
  alSalir,
}: PropiedadesCamposAgregar & { readonly alSalir: () => void }) {
  return (
    <FilaCampos>
      <Campo
        etiqueta="Desde"
        ayuda="El número de la puerta: 101, A1, Cabaña 3."
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={20}
        onBlur={alSalir}
        aria-required
        value={vivo.desde}
        error={errores.desde}
        onChange={alCambiar(vivo.setDesde, 'desde', 'hasta')}
      />
      <Campo
        etiqueta="Hasta (opcional)"
        ayuda="Déjalo vacío si es una sola."
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={20}
        onBlur={alSalir}
        value={vivo.hasta}
        error={errores.hasta}
        onChange={alCambiar(vivo.setHasta, 'desde', 'hasta')}
      />
    </FilaCampos>
  );
}

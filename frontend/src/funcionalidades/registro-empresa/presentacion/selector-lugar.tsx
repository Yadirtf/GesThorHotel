import { DEPARTAMENTOS, municipiosDe } from '@/compartido/dominio/divipola/divipola';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';

import type { useFormularioRegistro } from './use-formulario-registro';

type Enlazar = ReturnType<typeof useFormularioRegistro>['enlazar'];

const DEPARTAMENTOS_OPCIONES = DEPARTAMENTOS.map((d) => ({ valor: d.codigo, texto: d.nombre }));

/** Ayuda de la ciudad: dice qué falta, también cuando cambiar el departamento la vació. */
function ayudaCiudad(codigoDepartamento: string, ciudad: string): string | undefined {
  if (codigoDepartamento === '') return 'Se activa al elegir el departamento.';
  if (ciudad !== '') return undefined;
  const departamento = DEPARTAMENTOS.find((d) => d.codigo === codigoDepartamento);
  return departamento ? `Ahora elige la ciudad de ${departamento.nombre}.` : undefined;
}

/**
 * Departamento y luego ciudad o municipio, de la DIVIPOLA del DANE: sin errores de escritura y
 * con el nombre oficial. La ciudad queda inactiva hasta elegir el departamento; cambiarlo la vacía
 * (o la elige sola si hay una única, como Bogotá), lo hace el formulario.
 */
export function SelectorLugar({ enlazar }: { readonly enlazar: Enlazar }) {
  const departamento = enlazar('sede.departamento');
  const ciudad = enlazar('sede.ciudad');
  const municipios = municipiosDe(departamento.value);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <CampoSeleccion
        etiqueta="Departamento"
        indicacion="Elige uno"
        opciones={DEPARTAMENTOS_OPCIONES}
        autoComplete="address-level1"
        aria-required
        {...departamento}
      />
      <CampoSeleccion
        etiqueta="Ciudad o municipio"
        indicacion={departamento.value === '' ? '—' : 'Elige una'}
        opciones={municipios.map((m) => ({ valor: m.codigo, texto: m.nombre }))}
        ayuda={ayudaCiudad(departamento.value, ciudad.value)}
        ayudaViva
        autoComplete="address-level2"
        disabled={departamento.value === ''}
        aria-required
        {...ciudad}
      />
    </div>
  );
}

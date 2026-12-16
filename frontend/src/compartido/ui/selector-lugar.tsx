import { DEPARTAMENTOS, municipiosDe } from '@gesthor/dominio';

import { CampoSeleccion, type PropiedadesCampoSeleccion } from './campo-seleccion';

/** Lo que el formulario enlaza en cada lista: valor, cambio, error, nombre y lo demás del select. */
export type EnlaceLugar = Omit<
  PropiedadesCampoSeleccion,
  'etiqueta' | 'opciones' | 'indicacion'
> & {
  readonly value: string;
};

const DEPARTAMENTOS_OPCIONES = DEPARTAMENTOS.map((d) => ({ valor: d.codigo, texto: d.nombre }));

/** Ayuda del municipio: dice qué falta, también cuando cambiar el departamento lo vació. */
function ayudaMunicipio(codigoDepartamento: string, municipio: string): string | undefined {
  if (codigoDepartamento === '') return 'Se activa al elegir el departamento.';
  if (municipio !== '') return undefined;
  const departamento = DEPARTAMENTOS.find((d) => d.codigo === codigoDepartamento);
  return departamento ? `Ahora elige la ciudad de ${departamento.nombre}.` : undefined;
}

/**
 * Departamento y luego ciudad o municipio, de la DIVIPOLA del DANE: sin errores de escritura y con el nombre
 * oficial. El valor de cada lista es su código. El municipio queda inactivo hasta elegir el departamento;
 * cambiarlo lo vacía (o lo elige solo si hay uno, como Bogotá): eso lo hace el formulario.
 */
export function SelectorLugar({
  departamento,
  municipio,
}: {
  readonly departamento: EnlaceLugar;
  readonly municipio: EnlaceLugar;
}) {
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
        ayuda={ayudaMunicipio(departamento.value, municipio.value)}
        ayudaViva
        autoComplete="address-level2"
        disabled={departamento.value === ''}
        aria-required
        {...municipio}
      />
    </div>
  );
}

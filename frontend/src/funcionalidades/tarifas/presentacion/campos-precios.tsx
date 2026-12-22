import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import { campoPrecio, type Campos, type PreciosEscritos, type Tipo } from '../dominio/tarifas';

/** Un precio por tipo de habitación, en el mismo orden en que se ven en Habitaciones. */
export function CamposPrecios({
  tipos,
  escritos,
  errores,
  ayuda,
  alCambiar,
}: {
  readonly tipos: readonly Tipo[];
  readonly escritos: PreciosEscritos;
  readonly errores: Campos;
  readonly ayuda?: (tipoId: string) => string | undefined;
  readonly alCambiar: (escritos: PreciosEscritos) => void;
}) {
  return (
    <FilaCampos>
      {tipos.map(({ tipoId, nombre }) => {
        const suAyuda = ayuda?.(tipoId);
        return (
          <CampoDinero
            key={tipoId}
            etiqueta={nombre}
            {...(suAyuda ? { ayuda: suAyuda } : {})}
            cifras={escritos[tipoId] ?? ''}
            error={errores[campoPrecio(tipoId)]}
            alCambiar={(cifras) => {
              alCambiar({ ...escritos, [tipoId]: cifras });
            }}
          />
        );
      })}
    </FilaCampos>
  );
}

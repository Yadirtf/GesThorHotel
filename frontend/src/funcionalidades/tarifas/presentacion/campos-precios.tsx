import type {
  Campos,
  PrecioDeTipo,
  PrecioEscrito,
  PreciosEscritos,
  Tipo,
} from '../dominio/tarifas';
import { CampoPrecioTipo } from './campo-precio-tipo';

/** El precio de cada tipo de habitación, en el mismo orden en que se ven en Habitaciones. */
export function CamposPrecios({
  tipos,
  escritos,
  errores,
  normalDe,
  alCambiar,
  alSalir,
}: {
  readonly tipos: readonly Tipo[];
  readonly escritos: PreciosEscritos;
  readonly errores: Campos;
  /** Solo en una temporada: el precio normal de cada tipo. */
  readonly normalDe?: (tipoId: string) => PrecioDeTipo | null;
  /** Recibe cómo quedan los precios y los campos cuyo error ya no aplica. */
  readonly alCambiar: (
    siguiente: (antes: PreciosEscritos) => PreciosEscritos,
    campos: readonly string[],
  ) => void;
  readonly alSalir: (campos: readonly string[]) => void;
}) {
  return (
    <ul className="divide-y divide-borde">
      {tipos.map((tipo) => {
        const escrito = escritos[tipo.tipoId];
        if (!escrito) return null;
        return (
          <CampoPrecioTipo
            key={tipo.tipoId}
            tipo={tipo}
            escrito={escrito}
            errores={errores}
            normal={normalDe?.(tipo.tipoId)}
            alCambiar={(cambio, campos) => {
              const { tipoId } = tipo;
              alCambiar(
                (antes) => ({
                  ...antes,
                  [tipoId]: { ...(antes[tipoId] ?? escrito), ...cambio } satisfies PrecioEscrito,
                }),
                [...campos, 'precios'],
              );
            }}
            alSalir={alSalir}
          />
        );
      })}
    </ul>
  );
}

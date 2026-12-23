import { BarraAviso } from '@/compartido/ui/barra-aviso';

import type { EstadoCambios } from '../dominio/avisos';
import type { CambioEstado } from '../dominio/estado-limpieza';
import { textoAviso, textoSinGuardar } from './textos-limpieza';

/** Cómo le fue al último cambio. Los que no se guardaron mandan sobre lo demás hasta reintentar o descartar. */
export function AvisoCambio({
  cambios: { enCurso, fallidos, ultimo },
  puedeDeshacer,
  alReintentar,
  alDeshacer,
  alCerrar,
}: {
  readonly cambios: EstadoCambios;
  readonly puedeDeshacer: (cambio: CambioEstado) => boolean;
  readonly alReintentar: (cambios: readonly CambioEstado[]) => void;
  readonly alDeshacer: (cambio: CambioEstado) => void;
  readonly alCerrar: () => void;
}) {
  if (fallidos.length > 0) {
    return (
      <BarraAviso
        texto={textoSinGuardar(fallidos.map(({ numero }) => numero))}
        tono="peligro"
        accion={{
          texto: fallidos.length === 1 ? 'Reintentar' : 'Reintentar todos',
          alTocar: () => {
            alReintentar(fallidos);
          },
        }}
        alCerrar={alCerrar}
      />
    );
  }
  if (!ultimo) {
    const [primero] = enCurso;
    const guardando =
      enCurso.length > 1
        ? `Guardando ${enCurso.length} habitaciones…`
        : primero && `Guardando la ${primero.numero}…`;
    return <BarraAviso texto={guardando ?? null} />;
  }
  const deshacible = ultimo.tipo === 'hecho' && puedeDeshacer(ultimo.cambio) ? ultimo.cambio : null;
  const bien = ultimo.tipo === 'hecho' || ultimo.tipo === 'deshecho';
  return (
    <BarraAviso
      texto={textoAviso(ultimo)}
      tono={bien ? 'exito' : 'advertencia'}
      {...(deshacible
        ? {
            accion: {
              texto: 'Deshacer',
              alTocar: () => {
                alDeshacer(deshacible);
              },
            },
          }
        : {})}
      alCerrar={alCerrar}
    />
  );
}

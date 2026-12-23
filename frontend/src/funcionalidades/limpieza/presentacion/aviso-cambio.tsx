import type { Permiso } from '@/compartido/dominio/roles';
import { BarraAviso } from '@/compartido/ui/barra-aviso';

import type { EstadoCambios } from '../dominio/avisos';
import { type CambioEstado, puedeDejar } from '../dominio/estado-limpieza';
import { textoAviso } from './textos-limpieza';

/** Cómo le fue al último cambio. Uno sin guardar manda sobre lo demás hasta que se reintente o se descarte. */
export function AvisoCambio({
  cambios: { enCurso, fallidos, ultimo },
  permisos,
  alReintentar,
  alDeshacer,
  alCerrar,
}: {
  readonly cambios: EstadoCambios;
  readonly permisos: readonly Permiso[];
  readonly alReintentar: (cambio: CambioEstado) => void;
  readonly alDeshacer: (cambio: CambioEstado) => void;
  readonly alCerrar: () => void;
}) {
  const [fallido] = fallidos;
  if (fallido) {
    return (
      <BarraAviso
        texto={`No se guardó el cambio de la ${fallido.numero}`}
        tono="peligro"
        accion={{
          texto: 'Reintentar',
          alTocar: () => {
            alReintentar(fallido);
          },
        }}
        alCerrar={alCerrar}
      />
    );
  }
  if (!ultimo) {
    const [primero] = enCurso;
    return <BarraAviso texto={primero ? `Guardando la ${primero.numero}…` : null} />;
  }
  const deshacible =
    ultimo.tipo === 'hecho' && puedeDejar(ultimo.cambio.antes, permisos) ? ultimo.cambio : null;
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

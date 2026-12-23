import { EstadoEnVivo } from '@/compartido/ui/estado-en-vivo';

import { textoALas } from './textos-limpieza';
import type { Lectura } from './use-tablero';

/** Si lo que se ve es de ahora: al día, en pausa o de hace un rato porque no hay conexión. */
export function EstadoTablero({
  lectura,
  cargando,
  enPausa,
  refrescar,
}: {
  readonly lectura: Lectura;
  readonly cargando: boolean;
  readonly enPausa: boolean;
  readonly refrescar: () => Promise<void>;
}) {
  const actualizar = { texto: 'Actualizar', alTocar: () => void refrescar() };
  const { error, leidoEn } = lectura;
  if (enPausa) {
    return (
      <EstadoEnVivo
        situacion="pausa"
        texto={`Ves lo de ${textoALas(leidoEn)}.`}
        accion={{ ...actualizar, texto: 'Toca para actualizar' }}
      />
    );
  }
  if (!error) return <EstadoEnVivo situacion="al-dia" texto="Al día. Se actualiza solo." />;
  if (cargando) return <EstadoEnVivo situacion="cargando" texto="Actualizando…" />;
  const causa = error.tipo === 'sin-conexion' ? 'Sin conexión' : 'No se pudo actualizar';
  return (
    <EstadoEnVivo
      situacion="atrasado"
      texto={`${causa}. Ves lo de ${textoALas(leidoEn)}.`}
      accion={actualizar}
    />
  );
}

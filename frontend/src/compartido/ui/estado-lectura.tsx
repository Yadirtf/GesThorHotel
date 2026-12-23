import { textoALas } from '../dominio/textos-tiempo';
import { EstadoEnVivo } from './estado-en-vivo';

/** Si lo que se ve es de ahora: al día, en pausa o de hace un rato porque no hay conexión. */
export function EstadoLectura({
  leidoEn,
  fallo,
  cargando,
  enPausa,
  refrescar,
}: {
  readonly leidoEn: number;
  /** Por qué no se pudo leer la última vez; null si lo que se ve es lo último. */
  readonly fallo: 'sin-conexion' | 'otro' | null;
  readonly cargando: boolean;
  readonly enPausa: boolean;
  readonly refrescar: () => Promise<void>;
}) {
  const actualizar = { texto: 'Actualizar', alTocar: () => void refrescar() };
  if (enPausa) {
    return (
      <EstadoEnVivo
        situacion="pausa"
        texto={`Ves lo de ${textoALas(leidoEn)}`}
        accion={{ ...actualizar, texto: 'Toca para actualizar' }}
      />
    );
  }
  if (!fallo) return <EstadoEnVivo situacion="al-dia" texto="Al día. Se actualiza solo." />;
  if (cargando) return <EstadoEnVivo situacion="cargando" texto="Actualizando…" />;
  const causa = fallo === 'sin-conexion' ? 'Sin conexión' : 'No se pudo actualizar';
  return (
    <EstadoEnVivo
      situacion="atrasado"
      texto={`${causa}. Ves lo de ${textoALas(leidoEn)}`}
      accion={actualizar}
    />
  );
}

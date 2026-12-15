import { BotonAlternar } from './boton-alternar';
import { useAtributoDocumento } from './use-atributo-documento';

type Densidad = 'estandar' | 'guiada';

/** Alterna la densidad estándar y la guiada (botones y texto más grandes). */
export function SelectorDensidad() {
  const [densidad, setDensidad] = useAtributoDocumento<Densidad>('densidad', () => 'estandar');
  const guiada = densidad === 'guiada';
  return (
    <BotonAlternar
      activo={guiada}
      icono="letra"
      alAlternar={() => {
        setDensidad(guiada ? 'estandar' : 'guiada');
      }}
    >
      Modo guiado
    </BotonAlternar>
  );
}

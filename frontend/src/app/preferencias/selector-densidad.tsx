import { BotonAlternar, type ConTexto } from './boton-alternar';
import { usePreferencias } from './proveedor-preferencias';

/** Alterna la densidad estándar y la guiada (botones y texto más grandes). */
export function SelectorDensidad(props: ConTexto) {
  const { densidad, setDensidad } = usePreferencias();
  const guiada = densidad === 'guiada';
  return (
    <BotonAlternar
      {...props}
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

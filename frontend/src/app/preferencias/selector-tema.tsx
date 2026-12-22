import { BotonAlternar, type ConTexto } from './boton-alternar';
import { usePreferencias } from './proveedor-preferencias';

/** Alterna entre el modo claro y el oscuro. */
export function SelectorTema(props: ConTexto) {
  const { tema, setTema } = usePreferencias();
  const oscuro = tema === 'oscuro';
  return (
    <BotonAlternar
      {...props}
      activo={oscuro}
      icono={oscuro ? 'luna' : 'sol'}
      alAlternar={() => {
        setTema(oscuro ? 'claro' : 'oscuro');
      }}
    >
      Modo oscuro
    </BotonAlternar>
  );
}

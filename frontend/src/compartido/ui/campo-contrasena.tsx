import { useState } from 'react';

import { Boton } from './boton';
import { Campo, type PropiedadesCampo } from './campo';

export interface PropiedadesCampoContrasena extends Omit<PropiedadesCampo, 'type' | 'accesorio'> {
  /** Qué muestra el botón, para el lector de pantalla. */
  readonly secreto?: string;
}

/**
 * Campo de contraseña con botón "Mostrar": escribir en el celular sin ver es la primera causa de
 * errores. El botón dice su estado (aria-pressed) y no envía el formulario.
 */
export function CampoContrasena({
  secreto = 'contraseña',
  ...propiedades
}: PropiedadesCampoContrasena) {
  const [visible, setVisible] = useState(false);
  return (
    <Campo
      {...propiedades}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      accesorio={
        <Boton
          variante="secundario"
          aria-pressed={visible}
          aria-label={`${visible ? 'Ocultar' : 'Mostrar'} ${secreto}`}
          onClick={() => {
            setVisible((antes) => !antes);
          }}
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </Boton>
      }
    />
  );
}

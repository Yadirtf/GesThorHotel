import { useState } from 'react';

import { Boton } from './boton';
import { Campo, type PropiedadesCampo } from './campo';

export type PropiedadesCampoContrasena = Omit<PropiedadesCampo, 'type' | 'accesorio'>;

/**
 * Campo de contraseña con botón "Mostrar": escribir en el celular sin ver es la primera causa de
 * errores. El botón dice su estado (aria-pressed) y no envía el formulario.
 */
export function CampoContrasena(propiedades: PropiedadesCampoContrasena) {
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
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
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

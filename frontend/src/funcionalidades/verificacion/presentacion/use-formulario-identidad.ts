import { useCallback, useRef, useState, type SyntheticEvent } from 'react';

import {
  codigoAppLimpio,
  validarCodigoApp,
  validarCodigoRecuperacion,
} from '@/funcionalidades/sesion';

import type { Identidad } from '../dominio/verificacion';

export type ModoCodigo = 'app' | 'recuperacion';

const validarContrasena = (texto: string) => (texto === '' ? 'Escribe tu contraseña' : undefined);

/**
 * Contraseña y código para confirmar que es la persona (#176). Los errores de forma aparecen al enviar, en el
 * primer campo con error; sin celular se cambia a un código de recuperación sin perder la contraseña.
 */
export function useFormularioIdentidad(
  alEnviar: (identidad: Identidad) => void,
  /** Lo que va antes en el mismo formulario: false si le falta algo, y ya quedó enfocado. */
  validarAntes: () => boolean = () => true,
) {
  const formulario = useRef<HTMLFormElement>(null);
  const [contrasena, setContrasena] = useState('');
  const [codigo, setCodigo] = useState('');
  const [modo, setModo] = useState<ModoCodigo>('app');
  const [intento, setIntento] = useState(false);
  const validarCodigo = modo === 'app' ? validarCodigoApp : validarCodigoRecuperacion;
  const errores = {
    contrasena: intento ? validarContrasena(contrasena) : undefined,
    codigo: intento ? validarCodigo(codigo) : undefined,
  };

  const enfocar = useCallback((nombre: 'contrasena' | 'codigo') => {
    const campo = formulario.current?.elements.namedItem(nombre);
    if (campo instanceof HTMLElement) campo.focus();
  }, []);

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setIntento(true);
    if (!validarAntes()) return;
    if (validarContrasena(contrasena)) {
      enfocar('contrasena');
      return;
    }
    if (validarCodigo(codigo)) {
      enfocar('codigo');
      return;
    }
    const limpio = modo === 'app' ? codigoAppLimpio(codigo) : codigo.trim();
    alEnviar({ contrasena, codigo: { tipo: modo, codigo: limpio } });
  };

  /**
   * Tras un rechazo de la identidad: el código de la app ya cambió, así que se vacía y se enfoca. Un código de
   * recuperación no se gasta si falló, así que se conserva (son 16 caracteres) y se enfoca la contraseña.
   */
  const trasRechazo = useCallback(() => {
    setIntento(false);
    if (modo === 'recuperacion') {
      enfocar('contrasena');
      return;
    }
    setCodigo('');
    enfocar('codigo');
  }, [enfocar, modo]);

  const cambiarModo = () => {
    setModo((antes) => (antes === 'app' ? 'recuperacion' : 'app'));
    setCodigo('');
    setIntento(false);
  };

  return {
    formulario,
    modo,
    cambiarModo,
    enviar,
    trasRechazo,
    contrasena: { value: contrasena, error: errores.contrasena, onChange: setContrasena },
    codigo: { value: codigo, error: errores.codigo, onChange: setCodigo },
  };
}

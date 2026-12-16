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
export function useFormularioIdentidad(alEnviar: (identidad: Identidad) => void) {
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

  /** Tras un rechazo: el código ya no sirve (cambió o se gastó); la contraseña se conserva. */
  const trasRechazo = useCallback(() => {
    setCodigo('');
    setIntento(false);
    enfocar('codigo');
  }, [enfocar]);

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

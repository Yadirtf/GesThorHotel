import { useState, type ChangeEvent } from 'react';

import type { CredencialesEntrada } from '../dominio/sesion';
import { validarCampoEntrada, type CampoEntrada } from '../dominio/validar-entrada';

/**
 * Lo escrito en el formulario de entrar y cuándo mostrar el error de cada campo: al salir de él (si escribió
 * algo) o al intentar entrar.
 */
export function useValoresEntrada(inicial: string) {
  const [valores, setValores] = useState<CredencialesEntrada>({
    identificador: inicial,
    contrasena: '',
  });
  const [tocados, setTocados] = useState<ReadonlySet<CampoEntrada>>(new Set());
  const [intentoEnviar, setIntentoEnviar] = useState(false);

  /** Tras una contraseña equivocada: se borra para reescribirla y sus errores se ocultan. */
  const reiniciarContrasena = () => {
    setValores((previos) => ({ ...previos, contrasena: '' }));
    setTocados(new Set());
    setIntentoEnviar(false);
  };

  const errorDe = (campo: CampoEntrada) =>
    intentoEnviar || (tocados.has(campo) && valores[campo] !== '')
      ? validarCampoEntrada(campo, valores)
      : undefined;

  const enlazar = (campo: CampoEntrada) => ({
    name: campo,
    value: valores[campo],
    error: errorDe(campo),
    onChange: (evento: ChangeEvent<HTMLInputElement>) => {
      setValores((previos) => ({ ...previos, [campo]: evento.target.value }));
    },
    onBlur: () => {
      setTocados((previos) => new Set(previos).add(campo));
    },
  });

  return {
    valores,
    enlazar,
    reiniciarContrasena,
    marcarIntento: () => {
      setIntentoEnviar(true);
    },
  };
}

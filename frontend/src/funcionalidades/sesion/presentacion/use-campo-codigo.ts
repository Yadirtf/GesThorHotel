import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';

/**
 * Un campo de código (de la app o de recuperación). El error de forma aparece al intentar enviar; tras un
 * código equivocado el campo se vacía para escribir el siguiente sin borrar.
 */
export function useCampoCodigo(validar: (texto: string) => string | undefined) {
  const formulario = useRef<HTMLFormElement>(null);
  const [texto, setTexto] = useState('');
  const [intento, setIntento] = useState(false);
  const error = intento ? validar(texto) : undefined;

  /** Llama a `alEnviar` solo si el texto tiene la forma; si no, enfoca el campo con su error. */
  const enviarCon =
    (alEnviar: (texto: string) => void) => (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      setIntento(true);
      if (validar(texto) !== undefined) {
        enfocarCodigo(formulario.current);
        return;
      }
      alEnviar(texto);
    };

  const reiniciar = () => {
    setTexto('');
    setIntento(false);
  };

  const enlazar = {
    name: 'codigo',
    value: texto,
    error,
    onChange: (evento: ChangeEvent<HTMLInputElement>) => {
      setTexto(evento.target.value);
    },
  };

  return { formulario, texto, enlazar, enviarCon, reiniciar };
}

export function enfocarCodigo(formulario: HTMLFormElement | null): boolean {
  const campo = formulario?.elements.namedItem('codigo');
  if (!(campo instanceof HTMLElement)) return false;
  campo.focus();
  return true;
}

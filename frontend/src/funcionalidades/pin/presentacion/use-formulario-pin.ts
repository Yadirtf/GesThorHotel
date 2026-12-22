import { type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { CampoPin, ValoresPin } from '../dominio/mi-pin';
import { useCasosPin } from './contexto-pin';
import { useAccionPin } from './use-pin';

const VACIO: ValoresPin = { pin: '', repetido: '', contrasena: '' };

export function useFormularioPin(alGuardar: () => void) {
  const casos = useCasosPin();
  const [valores, setValores] = useState(VACIO);
  const guardar = useAccionPin(casos.guardar, alGuardar);
  const formulario = useRef<HTMLFormElement>(null);
  const error = guardar.data?.ok === false ? guardar.data.error : null;
  const campos = error?.tipo === 'campos' ? error.campos : {};
  useEffect(() => {
    formulario.current?.querySelector('input')?.focus();
  }, []);
  useEffect(() => {
    if (error?.tipo === 'campos') enfocarPrimerError(formulario.current);
  }, [error]);
  const enlazar = (campo: CampoPin) => ({
    name: campo,
    value: valores[campo],
    error: campos[campo],
    onChange: (evento: { target: { value: string } }) => {
      const escrito = evento.target.value;
      const valor = campo === 'contrasena' ? escrito : escrito.replace(/\D/g, '').slice(0, 6);
      setValores((previos) => ({ ...previos, [campo]: valor }));
    },
  });
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!guardar.isPending) guardar.mutate(valores);
  };
  return { formulario, enlazar, enviar, guardar, error };
}

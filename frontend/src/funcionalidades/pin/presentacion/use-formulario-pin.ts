import { type FocusEvent, type SyntheticEvent, useEffect, useRef, useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import { type CampoPin, type ErroresPin, validarPin, type ValoresPin } from '../dominio/mi-pin';
import { useCasosPin } from './contexto-pin';
import { useAccionPin } from './use-pin';

const VACIO: ValoresPin = { pin: '', repetido: '', contrasena: '' };

export function useFormularioPin(alGuardar: () => void) {
  const casos = useCasosPin();
  const [valores, setValores] = useState(VACIO);
  const [errores, setErrores] = useState<ErroresPin>({});
  const [rechazos, setRechazos] = useState(0);
  const guardar = useAccionPin(casos.guardar, alGuardar);
  const formulario = useRef<HTMLFormElement>(null);
  const error = guardar.data?.ok === false ? guardar.data.error : null;
  useEffect(() => {
    formulario.current?.querySelector('input')?.focus();
  }, []);
  // En un efecto: con los errores ya pintados.
  useEffect(() => {
    if (rechazos > 0) enfocarPrimerError(formulario.current);
  }, [rechazos]);
  const enlazar = (campo: CampoPin) => ({
    name: campo,
    value: valores[campo],
    error: errores[campo],
    onChange: (evento: { target: { value: string } }) => {
      const escrito = evento.target.value;
      const valor = campo === 'contrasena' ? escrito : escrito.replace(/\D/g, '').slice(0, 6);
      setValores((previos) => ({ ...previos, [campo]: valor }));
      // Al corregirlo deja de estar en rojo; se vuelve a mirar al salir del campo.
      setErrores((previos) => ({ ...previos, [campo]: undefined }));
    },
    onBlur: (evento: FocusEvent) => {
      // Solo al pasar a otro campo: un error que aparece al tocar «Guardar» mueve el botón y el toque se pierde.
      if (valores[campo] === '' || !(evento.relatedTarget instanceof HTMLInputElement)) return;
      const validado = validarPin(valores);
      const hallado = validado.ok ? undefined : validado.error[campo];
      // Lo que ya dijo la API sigue hasta que se corrija.
      if (hallado) setErrores((previos) => ({ ...previos, [campo]: hallado }));
    },
  });
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (guardar.isPending) return;
    guardar.mutate(valores, {
      onSuccess: (r) => {
        if (r.ok || r.error.tipo !== 'campos') return;
        setErrores(r.error.campos);
        setRechazos((n) => n + 1);
      },
    });
  };
  return { formulario, enlazar, enviar, guardar, error };
}

import { useMutation } from '@tanstack/react-query';
import { useCallback, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';

import type { ErrorSesion, Perfil } from '../dominio/sesion';
import { useSesion } from './contexto-sesion';
import { enfocarCodigo } from './use-campo-codigo';

const CIFRAS_PIN = 6;

/** El PIN sale solo al escribir la sexta cifra: es lo que se hace decenas de veces por turno (#66). */
export function usePasoPin(miembroId: string, alEntrar: (perfil: Perfil) => void) {
  const { entrarConPin } = useSesion();
  const formulario = useRef<HTMLFormElement>(null);
  const [pin, setPin] = useState('');
  const [intento, setIntento] = useState(false);
  const mutacion = useMutation({
    mutationFn: (escrito: string) => entrarConPin(miembroId, escrito),
    gcTime: 0,
    onSuccess: (r) => {
      if (r.ok) {
        alEntrar(r.valor);
        return;
      }
      // Si no fue el PIN lo que falló, se conserva para reintentar con «Entrar».
      if (r.error.tipo === 'pin-incorrecto' || r.error.tipo === 'pide-contrasena') setPin('');
      setIntento(false);
    },
  });
  const enfocarCampo = useCallback(
    (e: ErrorSesion) => e.tipo === 'pin-incorrecto' && enfocarCodigo(formulario.current),
    [],
  );
  const enlazar = {
    name: 'codigo',
    value: pin,
    error: intento && pin.length < CIFRAS_PIN ? 'Escribe tus 6 números' : undefined,
    onChange: (evento: ChangeEvent<HTMLInputElement>) => {
      if (mutacion.isPending) return;
      const cifras = evento.target.value.replace(/\D/g, '').slice(0, CIFRAS_PIN);
      setPin(cifras);
      if (cifras.length === CIFRAS_PIN && cifras !== pin) mutacion.mutate(cifras);
    },
  };
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (mutacion.isPending) return;
    setIntento(true);
    if (pin.length === CIFRAS_PIN) mutacion.mutate(pin);
    else enfocarCodigo(formulario.current);
  };
  const error = mutacion.data?.ok === false ? mutacion.data.error : null;
  return { formulario, enlazar, enviar, enfocarCampo, mutacion, error };
}

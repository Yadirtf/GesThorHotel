import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  codigoAppLimpio,
  enfocarCodigo,
  useCampoCodigo,
  validarCodigoApp,
} from '@/funcionalidades/sesion';

import type { CambioCelular } from '../dominio/verificacion';
import { useCasosVerificacion } from './contexto-verificacion';

/** Confirmar el celular nuevo con su primer código (#176). Un código equivocado vacía el campo y lo enfoca. */
export function useCambiarCelular(cambio: CambioCelular, alTerminar: () => void) {
  const casos = useCasosVerificacion();
  const { formulario, enlazar, enviarCon, reiniciar } = useCampoCodigo(validarCodigoApp);
  const enfocar = useCallback(() => enfocarCodigo(formulario.current), [formulario]);
  const mutacion = useMutation({
    mutationFn: (texto: string) => casos.confirmarCambio(cambio.desafio, codigoAppLimpio(texto)),
    gcTime: 0,
    onSuccess: (r) => {
      if (r.ok) alTerminar();
      else if (r.error.tipo === 'codigo-invalido') {
        reiniciar();
        enfocar();
      }
    },
  });
  const error = mutacion.data?.ok === false ? mutacion.data.error : null;
  const enviar = enviarCon((texto) => {
    mutacion.mutate(texto);
  });
  return { formulario, enlazar, enviar, mutacion, error };
}

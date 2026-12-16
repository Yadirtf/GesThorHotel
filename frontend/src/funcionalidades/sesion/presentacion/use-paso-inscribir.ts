import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { codigoAppLimpio, validarCodigoApp } from '../dominio/codigo-verificacion';
import type { ErrorSesion } from '../dominio/sesion';
import { type SesionPorAbrir, useSesion } from './contexto-sesion';
import { enfocarCodigo, useCampoCodigo } from './use-campo-codigo';

/** Confirmar la app recién conectada con su primer código (#62). */
export function usePasoInscribir(
  desafio: string,
  alActivar: (sesion: SesionPorAbrir, codigos: readonly string[]) => void,
) {
  const { activarSegundoFactor } = useSesion();
  const { formulario, enlazar, enviarCon, reiniciar } = useCampoCodigo(validarCodigoApp);
  const mutacion = useMutation({
    mutationFn: (texto: string) => activarSegundoFactor(desafio, codigoAppLimpio(texto)),
    onSuccess: (r) => {
      if (r.ok) alActivar(r.valor, r.valor.codigosRecuperacion);
      else if (r.error.tipo === 'codigo-invalido') reiniciar();
    },
  });
  const enfocarCampo = useCallback(
    (e: ErrorSesion) => e.tipo === 'codigo-invalido' && enfocarCodigo(formulario.current),
    [formulario],
  );
  const error = mutacion.data && !mutacion.data.ok ? mutacion.data.error : null;
  const enviar = enviarCon((texto) => {
    mutacion.mutate(texto);
  });
  return { formulario, enlazar, mutacion, error, enfocarCampo, enviar };
}

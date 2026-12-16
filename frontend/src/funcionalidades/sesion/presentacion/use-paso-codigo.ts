import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import {
  codigoAppLimpio,
  validarCodigoApp,
  validarCodigoRecuperacion,
} from '../dominio/codigo-verificacion';
import type { ErrorSesion } from '../dominio/sesion';
import { type SesionPorAbrir, useSesion } from './contexto-sesion';
import { enfocarCodigo, useCampoCodigo } from './use-campo-codigo';

export type ModoCodigo = 'app' | 'recuperacion';

/** Estado del paso del código (#62): con la app o con uno de recuperación, y su envío. */
export function usePasoCodigo(
  desafio: string,
  alVerificar: (sesion: SesionPorAbrir, codigosRestantes: number | null) => void,
) {
  const { verificarCodigo } = useSesion();
  const [modo, setModo] = useState<ModoCodigo>('app');
  const { formulario, enlazar, enviarCon, reiniciar } = useCampoCodigo(
    modo === 'app' ? validarCodigoApp : validarCodigoRecuperacion,
  );
  const mutacion = useMutation({
    mutationFn: (texto: string) =>
      verificarCodigo(desafio, {
        tipo: modo,
        codigo: modo === 'app' ? codigoAppLimpio(texto) : texto,
      }),
    onSuccess: (r) => {
      if (r.ok) alVerificar(r.valor, r.valor.codigosRestantes);
      else if (r.error.tipo === 'codigo-invalido') reiniciar();
    },
  });
  const enfocarCampo = useCallback(
    (e: ErrorSesion) => e.tipo === 'codigo-invalido' && enfocarCodigo(formulario.current),
    [formulario],
  );
  const cambiarModo = () => {
    setModo(modo === 'app' ? 'recuperacion' : 'app');
    reiniciar();
    mutacion.reset();
  };
  const error = mutacion.data && !mutacion.data.ok ? mutacion.data.error : null;
  const enviar = enviarCon((texto) => {
    mutacion.mutate(texto);
  });
  return { modo, cambiarModo, formulario, enlazar, mutacion, error, enfocarCampo, enviar };
}

import { useMutation } from '@tanstack/react-query';
import { useRef, type SyntheticEvent } from 'react';

import type { CredencialesEntrada, PasoPendiente, Perfil } from '../dominio/sesion';
import { CAMPOS_ENTRADA, validarEntrada, type CampoEntrada } from '../dominio/validar-entrada';
import { useSesion } from './contexto-sesion';
import { useRetoEntrada } from './use-reto-entrada';
import { useValoresEntrada } from './use-valores-entrada';

/** Quien ya entró con PIN y ahora escribe su contraseña (#66). */
export interface EntradaFija {
  readonly empresaId: string;
  /** false: se perdería algo sin terminar y prefiere quedarse. */
  readonly confirmar?: () => boolean;
}

/**
 * Envío del formulario para entrar, con el reto de Turnstile si la API lo pide. Si la contraseña no coincide se
 * borra y recibe el foco, para escribirla de nuevo sin buscar el campo; el correo o usuario se conserva. Si la cuenta debe dar el código (#62), pasa al paso
 * siguiente con el desafío.
 */
export function useFormularioEntrar(
  inicial: string,
  alEntrar: (perfil: Perfil) => void,
  alPedirCodigo: (paso: PasoPendiente, identificador: string) => void,
  fijo?: EntradaFija,
) {
  const { entrar } = useSesion();
  const formulario = useRef<HTMLFormElement>(null);
  const { valores, enlazar, reiniciarContrasena, marcarIntento } = useValoresEntrada(inicial);
  const mutacion = useMutation({
    mutationFn: (credenciales: CredencialesEntrada) =>
      entrar(fijo ? { ...credenciales, empresaId: fijo.empresaId } : credenciales),
    // Lleva la contraseña: no queda en el caché.
    gcTime: 0,
    onSuccess: (resultado) => {
      if (!resultado.ok) {
        reto.alFallar(resultado.error);
        if (resultado.error.tipo === 'credenciales') reiniciarContrasena();
      } else if (resultado.valor.tipo === 'abierta') alEntrar(resultado.valor.perfil);
      else alPedirCodigo(resultado.valor, valores.identificador.trim());
    },
  });

  const reto = useRetoEntrada((token) => {
    enviarCon(valores, token, mutacion.mutate);
  });

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (mutacion.isPending || reto.reto.esperando) return;
    marcarIntento();
    const validado = validarEntrada(valores);
    if (!validado.ok) {
      enfocar(
        formulario.current,
        CAMPOS_ENTRADA.find((campo) => validado.error[campo]),
      );
      return;
    }
    if (fijo?.confirmar?.() === false) return;
    // Si la API pidió el reto y aún se resuelve, el intento sale solo en cuanto llegue el token.
    reto.pedirEnvio();
  };

  return { formulario, enlazar, enviar, mutacion, reto };
}

/** Envía lo escrito con el token del reto, si lo hay. Lo invalido nunca sale. */
function enviarCon(
  valores: CredencialesEntrada,
  verificacionHumana: string | null,
  mutar: (credenciales: CredencialesEntrada) => void,
): void {
  const validado = validarEntrada(valores);
  if (!validado.ok) return;
  mutar(verificacionHumana ? { ...validado.valor, verificacionHumana } : validado.valor);
}

export function enfocar(formulario: HTMLFormElement | null, campo: CampoEntrada | undefined) {
  const elemento = campo ? formulario?.elements.namedItem(campo) : null;
  if (elemento instanceof HTMLElement) elemento.focus();
}

import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';

import type { CredencialesEntrada, Perfil } from '../dominio/sesion';
import {
  CAMPOS_ENTRADA,
  validarCampoEntrada,
  validarEntrada,
  type CampoEntrada,
} from '../dominio/validar-entrada';
import { useSesion } from './contexto-sesion';
import { useRetoEntrada } from './use-reto-entrada';

/**
 * Estado del formulario para entrar. El error de un campo aparece al salir de él (si escribió algo) o al
 * intentar entrar. Si la contraseña no coincide se borra y recibe el foco, para escribirla de nuevo sin
 * buscar el campo; el correo o usuario se conserva.
 */
export function useFormularioEntrar(
  identificadorInicial: string,
  alEntrar: (perfil: Perfil) => void,
) {
  const { entrar } = useSesion();
  const formulario = useRef<HTMLFormElement>(null);
  const [valores, setValores] = useState<CredencialesEntrada>({
    identificador: identificadorInicial,
    contrasena: '',
  });
  const [tocados, setTocados] = useState<ReadonlySet<CampoEntrada>>(new Set());
  const [intentoEnviar, setIntentoEnviar] = useState(false);

  const mutacion = useMutation({
    mutationFn: entrar,
    onSuccess: (resultado) => {
      if (resultado.ok) {
        alEntrar(resultado.valor);
        return;
      }
      reto.alFallar(resultado.error);
      if (resultado.error.tipo === 'credenciales') {
        setValores((previos) => ({ ...previos, contrasena: '' }));
        setTocados(new Set());
        setIntentoEnviar(false);
      }
    },
  });

  const reto = useRetoEntrada((token) => {
    enviarCon(valores, token, mutacion.mutate);
  });

  const errorDe = (campo: CampoEntrada): string | undefined => {
    const visible = intentoEnviar || (tocados.has(campo) && valores[campo] !== '');
    return visible ? validarCampoEntrada(campo, valores) : undefined;
  };

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (mutacion.isPending || reto.reto.esperando) return;
    setIntentoEnviar(true);
    const validado = validarEntrada(valores);
    if (!validado.ok) {
      enfocar(
        formulario.current,
        CAMPOS_ENTRADA.find((campo) => validado.error[campo]),
      );
      return;
    }
    // Si la API pidió el reto y aún se resuelve, el intento sale solo en cuanto llegue el token.
    reto.pedirEnvio();
  };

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

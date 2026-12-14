import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';

import {
  CAMPOS_REGISTRO,
  VALORES_VACIOS,
  type CampoRegistro,
  type ErroresCampos,
  type ValoresRegistro,
} from '../dominio/formulario-registro';
import { validarCampo, validarRegistro } from '../dominio/validar-registro';
import { useRegistrarEmpresa } from './contexto-registro';

/**
 * Estado del formulario de registro. Un campo muestra su error al salir de él (si escribió algo) o
 * al intentar enviar; el error que trae la API se borra en cuanto se corrige el campo. Al fallar,
 * el foco va al primer campo marcado para no obligar a buscarlo.
 */
export function useFormularioRegistro() {
  const registrarEmpresa = useRegistrarEmpresa();
  const formulario = useRef<HTMLFormElement>(null);
  const [valores, setValores] = useState<ValoresRegistro>(VALORES_VACIOS);
  const [tocados, setTocados] = useState<ReadonlySet<CampoRegistro>>(new Set());
  const [intentoEnviar, setIntentoEnviar] = useState(false);
  const [erroresApi, setErroresApi] = useState<ErroresCampos>({});

  const mutacion = useMutation({
    mutationFn: registrarEmpresa,
    onSuccess: (resultado) => {
      if (!resultado.ok && resultado.error.tipo === 'campos') {
        setErroresApi(resultado.error.campos);
        enfocarPrimero(formulario.current, resultado.error.campos);
      }
    },
  });

  const errorDe = (campo: CampoRegistro): string | undefined => {
    const api = erroresApi[campo];
    if (api) return api;
    const visible = intentoEnviar || (tocados.has(campo) && valores[campo] !== '');
    return visible ? validarCampo(campo, valores) : undefined;
  };

  const cambiar = (campo: CampoRegistro, valor: string) => {
    setValores((previos) => ({ ...previos, [campo]: valor }));
    setErroresApi((previos) => sinCampo(previos, campo));
  };

  const tocar = (campo: CampoRegistro) => {
    setTocados((previos) => new Set(previos).add(campo));
  };

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (mutacion.isPending) return;
    setIntentoEnviar(true);
    const locales = validarRegistro(valores);
    if (!locales.ok) {
      enfocarPrimero(formulario.current, locales.error);
      return;
    }
    mutacion.mutate(valores);
  };

  /** Lo que cada campo necesita: nombre, valor, error y sus eventos. */
  const enlazar = (campo: CampoRegistro) => ({
    name: campo,
    value: valores[campo],
    error: errorDe(campo),
    onChange: (evento: ChangeEvent<HTMLInputElement>) => {
      cambiar(campo, evento.target.value);
    },
    onBlur: () => {
      tocar(campo);
    },
  });

  const errores = CAMPOS_REGISTRO.flatMap((campo) => {
    const mensaje = errorDe(campo);
    return mensaje ? [{ campo, mensaje }] : [];
  });

  return { formulario, enlazar, errores, intentoEnviar, enviar, mutacion };
}

function sinCampo(errores: ErroresCampos, campo: CampoRegistro): ErroresCampos {
  return Object.fromEntries(Object.entries(errores).filter(([clave]) => clave !== campo));
}

/** Lleva el foco al primer campo con error, en el orden en que aparecen en pantalla. */
export function enfocarPrimero(formulario: HTMLFormElement | null, errores: ErroresCampos): void {
  const primero = CAMPOS_REGISTRO.find((campo) => errores[campo]);
  if (!formulario || !primero) return;
  const elemento = formulario.elements.namedItem(primero);
  if (elemento instanceof HTMLElement) elemento.focus();
}

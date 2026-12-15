import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';

import { municipiosDe } from '@/compartido/dominio/divipola/divipola';
import { useReto } from '@/compartido/ui/use-reto';

import {
  CAMPOS_REGISTRO,
  VALORES_VACIOS,
  type CampoRegistro,
  type ErroresCampos,
  type ValoresRegistro,
} from '../dominio/formulario-registro';
import { validarCampo, validarRegistro } from '../dominio/validar-registro';
import { useDependenciasRegistro } from './contexto-registro';

/**
 * Estado del formulario de registro. Un campo muestra su error al salir de él (si escribió algo) o
 * al intentar enviar; el error que trae la API se borra en cuanto se corrige el campo. Al fallar,
 * el foco va al primer campo marcado para no obligar a buscarlo.
 */
export function useFormularioRegistro() {
  const { registrarEmpresa, retoHumano } = useDependenciasRegistro();
  const formulario = useRef<HTMLFormElement>(null);
  const [valores, setValores] = useState<ValoresRegistro>(VALORES_VACIOS);
  const [tocados, setTocados] = useState<ReadonlySet<CampoRegistro>>(new Set());
  const [intentoEnviar, setIntentoEnviar] = useState(false);
  const [erroresApi, setErroresApi] = useState<ErroresCampos>({});

  const mutacion = useMutation({
    mutationFn: (verificacion: string | null) => registrarEmpresa(valores, verificacion),
    onSuccess: (resultado) => {
      // El token es de un solo uso: tras cualquier fallo se pide uno nuevo.
      if (!resultado.ok) reto.reiniciar();
      if (!resultado.ok && resultado.error.tipo === 'campos') {
        setErroresApi(resultado.error.campos);
        enfocarPrimero(formulario.current, resultado.error.campos);
      }
    },
  });

  const reto = useReto(retoHumano, mutacion.mutate);

  const errorDe = (campo: CampoRegistro): string | undefined => {
    const api = erroresApi[campo];
    if (api) return api;
    const visible = intentoEnviar || (tocados.has(campo) && valores[campo] !== '');
    return visible ? validarCampo(campo, valores) : undefined;
  };

  const cambiar = (campo: CampoRegistro, valor: string) => {
    // Otro departamento deja sin sentido la ciudad elegida: se vuelve a elegir, salvo que haya
    // una sola (Bogotá), que se elige sola.
    const reinicio = campo === 'sede.departamento' ? { 'sede.ciudad': ciudadUnica(valor) } : {};
    setValores((previos) => ({ ...previos, ...reinicio, [campo]: valor }));
    setErroresApi((previos) =>
      sinCampo(sinCampo(previos, campo), campo === 'sede.departamento' ? 'sede.ciudad' : campo),
    );
  };

  const tocar = (campo: CampoRegistro) => {
    setTocados((previos) => new Set(previos).add(campo));
  };

  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (mutacion.isPending || reto.esperando) return;
    setIntentoEnviar(true);
    const locales = validarRegistro(valores);
    if (!locales.ok) {
      enfocarPrimero(formulario.current, locales.error);
      return;
    }
    // Si el reto aún se resuelve, se envía solo en cuanto llegue el token.
    reto.pedirEnvio();
  };

  /** Lo que cada campo necesita: nombre, valor, error y sus eventos. */
  const enlazar = (campo: CampoRegistro) => ({
    name: campo,
    value: valores[campo],
    error: errorDe(campo),
    onChange: (evento: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      cambiar(campo, evento.target.value);
    },
    onBlur: () => {
      tocar(campo);
    },
  });

  const errores = listarErrores(errorDe);
  // Cuántos datos faltan o no son válidos aún, sin mostrar errores: alimenta el progreso del pie.
  const pendientes = CAMPOS_REGISTRO.filter((campo) => validarCampo(campo, valores)).length;
  return { formulario, enlazar, errores, pendientes, intentoEnviar, enviar, mutacion, reto };
}

/** Los errores visibles, en el orden de los campos en pantalla, para el resumen de arriba. */
function listarErrores(errorDe: (campo: CampoRegistro) => string | undefined) {
  return CAMPOS_REGISTRO.flatMap((campo) => {
    const mensaje = errorDe(campo);
    return mensaje ? [{ campo, mensaje }] : [];
  });
}

/** Código de la única ciudad del departamento, o vacío si hay que elegirla. */
function ciudadUnica(codigoDepartamento: string): string {
  const municipios = municipiosDe(codigoDepartamento);
  return municipios.length === 1 ? (municipios[0]?.codigo ?? '') : '';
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

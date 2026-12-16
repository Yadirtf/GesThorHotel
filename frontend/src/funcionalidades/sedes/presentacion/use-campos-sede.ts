import { municipiosDe } from '@gesthor/dominio';
import { useState, type ChangeEvent } from 'react';

import type { DatosSede, ErroresSede, Sede } from '../dominio/sede';

interface Valores {
  readonly nombre: string;
  readonly departamento: string;
  readonly municipio: string;
  readonly rnt: string;
}

/** Los valores del formulario a partir de la sede guardada (vacíos si es nueva). */
const inicialesDe = (sede: Sede | null): Valores => ({
  nombre: sede?.nombre ?? '',
  departamento: sede?.municipio?.codigo.slice(0, 2) ?? '',
  municipio: sede?.municipio?.codigo ?? '',
  rnt: sede?.rnt ?? '',
});

/**
 * Estado de los campos de una sede: nombre, departamento y municipio (DIVIPOLA) y RNT. Cambiar el departamento
 * vacía el municipio, o lo elige solo si hay uno (Bogotá). Cada error se borra al corregir su campo.
 */
export function useCamposSede(sede: Sede | null) {
  const [valores, setValores] = useState<Valores>(() => inicialesDe(sede));
  const [errores, setErrores] = useState<ErroresSede>({});
  const quitarError = (campo: keyof ErroresSede) => {
    setErrores((previos) =>
      Object.fromEntries(Object.entries(previos).filter(([c]) => c !== campo)),
    );
  };
  // El error del lugar se marca en la lista que falta: el departamento si está vacío, si no el municipio.
  const errorDe = (campo: keyof Valores, error: keyof ErroresSede) => {
    if (error !== 'municipioCodigo') return errores[error];
    const faltaDepartamento = valores.departamento === '';
    return (campo === 'departamento') === faltaDepartamento ? errores[error] : undefined;
  };
  const enlace = (campo: keyof Valores, error: keyof ErroresSede) => ({
    name: campo,
    value: valores[campo],
    error: errorDe(campo, error),
    onChange: (evento: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const valor = evento.target.value;
      setValores((previos) => {
        if (campo !== 'departamento') return { ...previos, [campo]: valor };
        const [unico, ...otros] = municipiosDe(valor);
        return {
          ...previos,
          departamento: valor,
          municipio: unico && otros.length === 0 ? unico.codigo : '',
        };
      });
      quitarError(error);
    },
  });
  const datos: DatosSede = {
    nombre: valores.nombre,
    municipioCodigo: valores.municipio,
    rnt: valores.rnt,
  };
  return {
    datos,
    errores,
    setErrores,
    nombre: enlace('nombre', 'nombre'),
    departamento: enlace('departamento', 'municipioCodigo'),
    municipio: enlace('municipio', 'municipioCodigo'),
    rnt: enlace('rnt', 'rnt'),
    reiniciar: (nueva: Sede | null) => {
      setValores(inicialesDe(nueva));
      setErrores({});
    },
  };
}

export type CamposSede = ReturnType<typeof useCamposSede>;

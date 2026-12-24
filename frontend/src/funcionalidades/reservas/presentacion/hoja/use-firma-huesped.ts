import { useState } from 'react';

import { useTrazo } from '@/compartido/ui/use-trazo';

import {
  type ErrorHoja,
  errorNombreEscrito,
  type Firma,
  type RespuestaHoja,
  seReintenta,
} from '../../dominio/hoja';

export type GuardarFirma = (firma: Firma) => RespuestaHoja<null>;

type Paso =
  | { readonly en: 'firmando' | 'guardando' | 'guardada' }
  /** No se sabe si quedó: solo se repite la misma, para no terminar con dos. */
  | { readonly en: 'en-duda' | 'rechazada'; readonly error: ErrorHoja };

/** Lo que el huésped dibuja o escribe, y cómo va el guardarlo. */
export function useFirmaHuesped(guardar: GuardarFirma) {
  const trazo = useTrazo();
  const [modo, setModo] = useState<Firma['tipo']>('trazo');
  const [volvioADibujar, setVolvioADibujar] = useState(false);
  const [nombre, setNombre] = useState('');
  const [falta, setFalta] = useState<string | null>(null);
  const [paso, setPaso] = useState<Paso>({ en: 'firmando' });
  const firma: Firma =
    modo === 'trazo' ? { tipo: 'trazo', trazos: trazo.trazos } : { tipo: 'nombre', nombre };
  const queFalta =
    modo === 'nombre'
      ? errorNombreEscrito(nombre)
      : trazo.seVe
        ? null
        : 'Firme en el recuadro o escriba su nombre.';
  return {
    ...{ trazo, modo, nombre, paso, firma },
    /** Al corregirlo, el aviso se va. */
    falta: queFalta === null && falta !== NO_SE_LEE ? null : falta,
    hayDibujo: trazo.trazos.length > 0,
    /** También lo que quedó en la otra forma de firmar. */
    sePierde: trazo.trazos.length > 0 || nombre.trim() !== '',
    escribir: (nuevo: string) => {
      setFalta(null);
      setNombre(nuevo);
    },
    borrar: () => {
      setFalta(null);
      trazo.borrar();
    },
    /** Ya había escrito su nombre: el recuadro toma el foco al volver. */
    volvioADibujar,
    cambiarModo: (nuevo: Firma['tipo']) => {
      setFalta(null);
      setVolvioADibujar(nuevo === 'trazo');
      setModo(nuevo);
    },
    /** false: falta algo, y se dice qué. */
    guardar: async (): Promise<boolean> => {
      if (queFalta) {
        setFalta(queFalta);
        return false;
      }
      setFalta(null);
      setPaso({ en: 'guardando' });
      const r = await guardar(firma);
      if (r.ok) {
        setPaso({ en: 'guardada' });
      } else if (r.error === 'no-se-lee') {
        setFalta(NO_SE_LEE);
        setPaso({ en: 'firmando' });
        return false;
      } else {
        setPaso({ en: seReintenta(r.error) ? 'en-duda' : 'rechazada', error: r.error });
      }
      return true;
    },
  };
}
export type FirmaHuesped = ReturnType<typeof useFirmaHuesped>;

const NO_SE_LEE = 'No pudimos leer su firma. Bórrela y firme otra vez.';

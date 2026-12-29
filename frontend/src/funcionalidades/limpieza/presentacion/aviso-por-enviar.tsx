import { useEffect } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { contarHabitaciones, porEnviar } from '../dominio/marcas';
import { textoAlEntrar } from './textos-envio';
import { useCola } from './use-cola';

/** Al entrar: lo marcado en este celular sigue ahí y sale con quien lo marcó. Sin nombres (#104). */
export function AvisoPorEnviar() {
  const { cola, marcas } = useCola();
  useEffect(() => {
    void cola.cargar();
  }, [cola]);
  const faltan = contarHabitaciones(porEnviar(marcas));
  return faltan > 0 ? <Aviso tono="info" titulo={textoAlEntrar(faltan)} className="mb-6" /> : null;
}

import { exito, type Fecha } from '@gesthor/dominio';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { Apartadas, ErrorApartar } from '../../dominio/apartadas';
import { useServicioReservas } from '../contexto-reservas';

export type AccionApartadas = 'plazo' | 'liberar';
interface Abierta {
  readonly accion: AccionApartadas;
  readonly lote: Apartadas;
}

/** Mover la fecha de lo apartado o devolverlo a la venta. Repetir cualquiera de las dos es seguro. */
export function useCambiarApartadas(sedeId: string, grupoId: string) {
  const servicio = useServicioReservas();
  const consultas = useQueryClient();
  const [abierta, setAbierta] = useState<Abierta | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{
    readonly causa: ErrorApartar;
    readonly vez: number;
  } | null>(null);
  const [hecha, setHecha] = useState<(Abierta & { readonly hasta: Fecha }) | null>(null);
  const enviar = async (cual: Abierta, hasta: Fecha) => {
    const { accion, lote } = cual;
    setEnviando(true);
    const r = await (accion === 'liberar'
      ? servicio.liberar(lote.bloqueoId)
      : servicio.cambiarPlazo(lote.bloqueoId, { hasta, hastaVista: lote.hasta }));
    setEnviando(false);
    if (r.ok) {
      consultas.setQueryData(['reservas', 'grupo', sedeId, grupoId], exito(r.valor));
      setAbierta(null);
      setHecha({ ...cual, hasta });
      return;
    }
    // Lo que se ve ya no es lo que hay.
    void consultas.invalidateQueries({ queryKey: ['reservas'] });
    setError((previo) => ({ causa: r.error, vez: (previo?.vez ?? 0) + 1 }));
  };
  return {
    ...{ abierta, enviando, error, hecha },
    abrir: (accion: AccionApartadas, lote: Apartadas) => {
      setError(null);
      setHecha(null);
      setAbierta({ accion, lote });
    },
    cerrar: () => {
      setAbierta(null);
    },
    confirmar: (hasta: Fecha) => {
      if (abierta && !enviando) void enviar(abierta, hasta);
    },
  };
}
export type CambioDeApartadas = ReturnType<typeof useCambiarApartadas>;

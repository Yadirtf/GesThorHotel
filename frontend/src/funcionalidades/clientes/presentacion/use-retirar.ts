import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import { type ErrorClientes, type Retirable, seRetiranCon } from '../dominio/cliente';
import type { Hotel } from '../dominio/cortesia';
import { useClientes } from './contexto-clientes';
import { textoRetirado } from './textos-clientes';

export interface PorRetirar {
  readonly modulo: Retirable;
  readonly sede: Hotel['sedes'][number];
}
export interface AlRetirar extends PorRetirar {
  readonly hotel: Pick<Hotel, 'hotelId' | 'razonSocial'>;
  /** Termina cuando la ficha ya llegó cambiada. */
  readonly alReleer: (quedo?: Hotel) => Promise<void>;
  readonly alRetirar: (hecho: string) => void;
}

/** No se sabe si quedó: se manda lo mismo otra vez, que no retira nada más. */
const enDuda = (error: ErrorClientes | null) =>
  error !== null && ['sin-respuesta', 'sin-conexion', 'inesperado'].includes(error.tipo);

export function useRetirar({ hotel, modulo, sede, alReleer, alRetirar }: AlRetirar) {
  const { retirar } = useClientes();
  const [motivo, setMotivo] = useState('');
  const [falta, setFalta] = useState<string>();
  // Los que se vieron al abrir: si la ficha se refresca detrás, lo que se confirma sigue siendo esto.
  const [modulos] = useState(() => seRetiranCon(modulo, sede.modulos));
  const accion = useMutation({
    mutationFn: () =>
      retirar({
        hotelId: hotel.hotelId,
        sedeId: sede.sedeId,
        modulos: modulos.map((m) => ({ modulo: m.modulo, venceEn: m.venceEn })),
        motivo: motivo.trim(),
      }),
    onSuccess: async (r) => {
      if (r.ok) await alReleer(r.valor);
      else if (!enDuda(r.error)) await alReleer();
    },
  });
  const error = accion.data && !accion.data.ok ? accion.data.error : null;
  return {
    motivo,
    falta,
    error,
    duda: enDuda(error),
    /** No hay nada que volver a mandar desde aquí. */
    terminal: error !== null && !enDuda(error) && !(error.tipo === 'rechazada' && error.corregible),
    intento: accion.submittedAt,
    enviando: accion.isPending,
    /** Los que se van con él porque no funcionan sin él. */
    tambien: modulos.slice(1),
    escribir: (texto: string) => {
      setMotivo(texto);
      setFalta(undefined);
    },
    enviar: (formulario: HTMLFormElement) => {
      if (accion.isPending) return;
      if (motivo.trim() === '') {
        setFalta('Escribe por qué lo retiras');
        enfocarPrimerError(formulario);
        return;
      }
      accion.mutate(undefined, {
        onSuccess: (r) => {
          if (r.ok)
            alRetirar(
              textoRetirado(
                r.valor,
                sede.sedeId,
                modulos.map((m) => m.modulo),
              ),
            );
        },
      });
    },
  };
}

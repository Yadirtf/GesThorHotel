import type { Resultado } from '@gesthor/dominio';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ErrorTarifas, Tarifas } from '../dominio/tarifas';
import { useCasosTarifas } from './contexto-tarifas';

/** Por sede: al cambiar de sede nunca se ven, ni un instante, los precios de la otra. */
const claveTarifas = (sedeId: string) => ['tarifas', sedeId] as const;

/** `fallo`: por qué no se pudo volver a pedir; lo que se ve es lo último que llegó. */
type Consultado = Resultado<Tarifas, ErrorTarifas> & { readonly fallo?: ErrorTarifas };

/**
 * Se piden cada vez que se abre una pantalla: un precio viejo se cobra. Si volver a pedirlas falla (se cayó el
 * internet), sigue lo último que llegó.
 */
export function useTarifas(sedeId: string) {
  const casos = useCasosTarifas();
  const consultas = useQueryClient();
  const queryKey = claveTarifas(sedeId);
  return useQuery({
    queryKey,
    refetchOnMount: 'always',
    queryFn: async (): Promise<Consultado> => {
      const nuevo = await casos.consultar();
      if (nuevo.ok || nuevo.error.tipo === 'sin-permiso') return nuevo;
      const previo = consultas.getQueryData<Consultado>(queryKey);
      return previo?.ok ? { ...previo, fallo: nuevo.error } : nuevo;
    },
  });
}

/** La tarifa de convenio de una empresa en la sede. Cuelga de las tarifas: archivar un plan también la cambia. */
export function useConvenio(sedeId: string, companiaId: string) {
  const casos = useCasosTarifas();
  return useQuery({
    queryKey: [...claveTarifas(sedeId), 'convenio', companiaId],
    refetchOnMount: 'always',
    queryFn: () => casos.convenioDe(companiaId),
  });
}

/** Un cambio de tarifas. Al terminar vuelve a pedirlas, también si la API lo rechaza: otra persona pudo cambiarlas. */
export function useAccionTarifas<E, T>(
  sedeId: string,
  accion: (entrada: E) => Promise<Resultado<T, ErrorTarifas>>,
) {
  const consultas = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: async (resultado) => {
      if (!resultado.ok && resultado.error.tipo === 'sin-conexion') return;
      const alDia = consultas.invalidateQueries({ queryKey: claveTarifas(sedeId) });
      // Con un error no se espera: se dice de una vez, y lo demás se actualiza por detrás.
      if (resultado.ok) await alDia;
    },
  });
}

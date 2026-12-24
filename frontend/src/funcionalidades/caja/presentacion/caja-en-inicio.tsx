import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';

import { pareceOlvidada } from '../dominio/caja';
import { textoCuando } from './textos-caja';
import { useMiCaja } from './use-caja';

/** En Inicio: que nadie se vaya sin cerrar. Si no se puede leer, no estorba. */
export function CajaEnInicio({
  sedeId,
  olvidada,
  sugerirAbrir,
  enlaceCaja,
  enlaceCerrar,
}: {
  readonly sedeId: string;
  /** true: solo si quedó olvidada, que va de primero. false: solo la del turno. */
  readonly olvidada: boolean;
  /** Quien supervisa no siempre cobra: a esa persona no se le recuerda abrirla. */
  readonly sugerirAbrir: boolean;
  readonly enlaceCaja: (texto: string) => ReactNode;
  readonly enlaceCerrar: (turnoId: string) => ReactNode;
}) {
  const { data, dataUpdatedAt } = useMiCaja(sedeId);
  if (!data) return null;
  const { abierta } = data;
  if (!abierta) {
    return !olvidada && sugerirAbrir ? (
      <p className="flex flex-wrap items-center gap-x-3 text-texto-suave">
        Aún no abres tu caja. La necesitas para recibir pagos.
        {enlaceCaja('Abrir mi caja')}
      </p>
    ) : null;
  }
  if (pareceOlvidada(abierta.abiertaEn, dataUpdatedAt) !== olvidada) return null;
  const cuando = textoCuando(abierta.abiertaEn, dataUpdatedAt);
  if (olvidada) {
    return (
      <Aviso tono="advertencia" titulo="Tu caja sigue abierta">
        <p>La abriste {cuando} Cuéntala y ciérrala antes de empezar otro turno.</p>
        <div className="mt-3">{enlaceCerrar(abierta.id)}</div>
      </Aviso>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-texto-suave">
      Tu caja está abierta desde {cuando.replace(/^hoy a /, '')}
      {enlaceCaja('Ir a mi caja')}
    </p>
  );
}

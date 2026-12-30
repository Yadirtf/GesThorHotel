import { textoCuando } from '@/compartido/dominio/textos-tiempo';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { FichaCliente } from '../dominio/cliente';
import { hoyEnColombia } from '../dominio/cortesia';
import { textoCambio } from './textos-clientes';

/** Los últimos cambios de módulos, con el porqué que escribió quien los dio o los retiró. */
export function HistorialCliente({ ficha }: { readonly ficha: FichaCliente }) {
  const hoy = hoyEnColombia();
  const sedeDe = (id: string) => ficha.sedes.find((s) => s.sedeId === id)?.nombre;
  if (ficha.historial.length === 0) return null;
  return (
    <Tarjeta aria-labelledby="titulo-historial" className="space-y-5">
      <div>
        <h2 id="titulo-historial" className="font-titulo text-subtitulo font-semibold">
          Últimos cambios
        </h2>
        <p className="text-texto-suave">El hotel no ve los motivos.</p>
      </div>
      <ol className="divide-y divide-borde">
        {ficha.historial.map((cambio, i) => (
          // La lista llega completa y en orden: un cambio no tiene otra identidad.
          <li
            key={`${cambio.cuando.getTime()}-${i}`}
            className="space-y-1 py-3 first:pt-0 last:pb-0"
          >
            <p className="font-semibold break-words">{textoCambio(cambio, hoy)}</p>
            {cambio.motivo ? <p className="break-words">«{cambio.motivo}»</p> : null}
            <p className="text-detalle text-texto-suave">
              {sedeDe(cambio.sedeId) ?? 'Una sede que ya no está activa'},{' '}
              {textoCuando(cambio.cuando)}
            </p>
          </li>
        ))}
      </ol>
    </Tarjeta>
  );
}

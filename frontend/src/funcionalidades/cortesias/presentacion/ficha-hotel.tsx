import { Nit } from '@gesthor/dominio';

import { Tarjeta } from '@/compartido/ui/tarjeta';

import { type Hotel, hoyEnColombia } from '../dominio/cortesia';
import { nombreModulo, textoModulo } from './textos-cortesias';

/** Con esto se confirma que es el hotel, y se ve qué tiene o tuvo cada sede. */
export function FichaHotel({ hotel }: { readonly hotel: Hotel }) {
  const hoy = hoyEnColombia();
  const nit = Nit.deTexto(hotel.nit);
  return (
    <Tarjeta aria-labelledby="titulo-hotel" className="space-y-5">
      <div>
        <h2 id="titulo-hotel" className="font-titulo text-subtitulo font-semibold break-words">
          {hotel.razonSocial}
        </h2>
        <p className="text-texto-suave">NIT {nit.ok ? nit.valor.aTextoLegible() : hotel.nit}</p>
      </div>
      <ul className="divide-y divide-borde">
        {hotel.sedes.map(({ sedeId, nombre, modulos }) => (
          <li key={sedeId} className="space-y-1 py-3 first:pt-0 last:pb-0">
            <h3 className="font-semibold break-words">{nombre}</h3>
            {modulos.length === 0 ? (
              <p className="text-texto-suave">Solo lo que trae todo hotel</p>
            ) : (
              <ul className="space-y-1">
                {modulos.map((m) => (
                  <li key={m.modulo}>
                    {nombreModulo(m.modulo)}:{' '}
                    <span className="text-texto-suave">{textoModulo(m, hoy)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

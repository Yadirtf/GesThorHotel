import { Link } from '@tanstack/react-router';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { queSeBusca, useNumeroBuscado } from '@/funcionalidades/huespedes';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import type { Situacion } from './resumen';

export interface PropiedadesSinResultados {
  readonly situacion: Situacion;
  readonly texto: string;
  /** Con PIN, las reservas que ya terminaron no se ven. */
  readonly conPin: boolean;
  /** El nombre de la sede donde se buscó, si entra a varias. */
  readonly sede: string | null;
  /** Si esa pantalla está en su menú. */
  readonly puede: (ruta: string) => boolean;
  readonly reintentar: () => void;
  readonly alCerrar: () => void;
}

/** Qué hacer cuando no hay resultados que mostrar: nunca un hueco en blanco. */
export function SinResultados({
  situacion,
  texto,
  conPin,
  sede,
  puede,
  reintentar,
  alCerrar,
}: PropiedadesSinResultados) {
  const buscado = useNumeroBuscado();
  if (situacion === 'faltan-letras') return <Pista>Escribe al menos 3 letras.</Pista>;
  if (situacion === 'falta-numero') return <Pista>Escribe el número completo.</Pista>;
  if (situacion === 'nombre-con-pin') {
    return (
      <Pista>
        Para buscar a un huésped por su nombre, entra con tu contraseña. Con tu PIN puedes buscarlo
        por el documento o el celular completos.
      </Pista>
    );
  }
  if (situacion === 'sin-conexion') {
    return (
      <Aviso tono="peligro" titulo="No hay conexión">
        <p>Revisa tu internet. Lo que escribiste sigue aquí.</p>
        <Boton variante="secundario" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      </Aviso>
    );
  }
  if (situacion !== 'nada') return null;
  const huespedes = puede('/huespedes');
  // Un número a medias, o el de una reserva, no es de un huésped nuevo.
  const deHuesped = queSeBusca(texto);
  return (
    <div className="space-y-3 px-3">
      <p className="font-semibold">No encontramos nada con eso</p>
      <p className="text-texto-suave">{consejo({ texto, conPin, puede })}</p>
      {sede && /\p{N}/u.test(texto) ? (
        <p className="text-texto-suave">
          Las reservas y las habitaciones se buscan solo en {sede}. Si es de otra, cambia de sede.
        </p>
      ) : null}
      {huespedes && !conPin && deHuesped ? (
        <Link
          to="/huespedes/nuevo"
          className={clasesEnlaceSecundario}
          onClick={() => {
            // Lo que se buscó ya queda escrito al registrar.
            buscado.poner(texto);
            alCerrar();
          }}
        >
          Registrar huésped
        </Link>
      ) : null}
    </div>
  );
}

function consejo({
  texto,
  conPin,
  puede,
}: Pick<PropiedadesSinResultados, 'texto' | 'conPin' | 'puede'>): string {
  if (!/\p{N}/u.test(texto)) {
    if (puede('/huespedes')) return 'Revisa cómo está escrito o busca por el documento.';
    return puede('/reservas')
      ? 'Escribe el número de la reserva.'
      : 'Escribe el número de la habitación.';
  }
  return conPin && puede('/reservas')
    ? 'Revisa el número. Si es una reserva que ya terminó o se canceló, entra con tu contraseña para verla.'
    : 'Revisa que el número esté completo.';
}

function Pista({ children }: { readonly children: string }) {
  return <p className="px-3 text-texto-suave">{children}</p>;
}

import { leerTelefono, type Resultado } from '@gesthor/dominio';
import { useMutation } from '@tanstack/react-query';
import { type ReactNode, type SyntheticEvent, useRef, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Encontrados, ErrorHuespedes } from '../dominio/huespedes';
import { AvisoDeFallo, erroresDe } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { ResultadosBusqueda } from './resultados-busqueda';
import { useNumeroBuscado } from './use-huespedes';

export interface PropiedadesPaginaBuscarHuesped {
  readonly enlaceNuevo: (texto: string, principal: boolean) => ReactNode;
  readonly enlaceFicha: (huespedId: string, nombre: string) => ReactNode;
  /** Solo para el dueño. */
  readonly enlaceContacto: ReactNode;
  readonly alEncontrar: (huespedId: string) => void;
  /** Lo que se acaba de hacer, para decirlo una vez. */
  readonly hecho: string | undefined;
}

/** Un documento que es de una sola persona lleva a su ficha; un celular puede ser de varias de la familia. */
const unicaFicha = (
  texto: string,
  r: Resultado<Encontrados, ErrorHuespedes>,
): string | undefined =>
  r.ok && r.valor.huespedes.length === 1 && !leerTelefono(texto)
    ? r.valor.huespedes[0]?.huespedId
    : undefined;

function useBusqueda(alEncontrar: (huespedId: string) => void) {
  const casos = useCasosHuespedes();
  const buscado = useNumeroBuscado();
  const refFormulario = useRef<HTMLFormElement>(null);
  // Al volver de una ficha que no era, el número sigue escrito.
  const [texto, setTexto] = useState(buscado.leer);
  const { data, mutate, reset, isPending, submittedAt } = useMutation({
    mutationFn: casos.buscar,
    gcTime: 0,
  });
  return {
    refFormulario,
    texto,
    resultado: data,
    buscando: isPending,
    envio: submittedAt,
    /** Lo que se muestra aquí: si es una sola ficha, ya se abrió. */
    encontrados: data?.ok && !unicaFicha(texto, data) ? data.valor : null,
    escribir: (nuevo: string) => {
      setTexto(nuevo);
      if (data) reset();
    },
    buscar: (evento: SyntheticEvent<HTMLFormElement>) => {
      evento.preventDefault();
      mutate(texto, {
        onSuccess: (r) => {
          const ficha = unicaFicha(texto, r);
          buscado.poner(r.ok ? texto.trim() : '');
          if (ficha) alEncontrar(ficha);
          else if (!r.ok) enfocarPrimerError(refFormulario.current);
        },
      });
    },
  };
}

export function PaginaBuscarHuesped({
  enlaceNuevo,
  enlaceFicha,
  enlaceContacto,
  alEncontrar,
  hecho,
}: PropiedadesPaginaBuscarHuesped) {
  const { refFormulario, texto, resultado, buscando, envio, encontrados, escribir, buscar } =
    useBusqueda(alEncontrar);
  return (
    <>
      <EncabezadoPagina
        titulo="Huéspedes"
        descripcion="Busca primero: si ya vino a cualquiera de tus sedes, su ficha existe."
      />
      {hecho ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={hecho} />
        </ZonaEnfocada>
      ) : null}
      <Tarjeta aria-label="Buscar huésped" className="space-y-5">
        <AvisoDeFallo resultado={resultado} clave={envio} conFormulario />
        <form ref={refFormulario} noValidate role="search" onSubmit={buscar} className="space-y-4">
          <Campo
            etiqueta="Documento o celular"
            ayuda="El número completo, con o sin puntos."
            autoComplete="off"
            autoFocus={!hecho}
            onFocus={(e) => {
              e.target.select();
            }}
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={40}
            value={texto}
            error={resultado ? erroresDe(resultado).texto : undefined}
            onChange={(e) => {
              escribir(e.target.value);
            }}
          />
          <Boton type="submit" className="w-full sm:w-auto" cargando={buscando}>
            {buscando ? 'Buscando…' : 'Buscar'}
          </Boton>
        </form>
      </Tarjeta>
      {encontrados ? (
        <ResultadosBusqueda key={envio} {...{ encontrados, enlaceNuevo, enlaceFicha }} />
      ) : null}
      {enlaceContacto}
    </>
  );
}

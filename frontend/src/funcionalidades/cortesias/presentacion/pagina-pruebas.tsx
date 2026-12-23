import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import {
  type CortesiaEscrita,
  type Hotel,
  hoyEnColombia,
  modulosParaDar,
  ultimoDiaDe,
} from '../dominio/cortesia';
import { AvisoError } from './aviso-error';
import { BuscarHotel } from './buscar-hotel';
import { useCortesias } from './contexto-cortesias';
import { FichaHotel } from './ficha-hotel';
import { FormularioCortesia } from './formulario-cortesia';
import { nombreModulo } from './textos-cortesias';

/** El hotel a la vista. `vez` cambia en cada búsqueda y cada entrega: el formulario empieza de nuevo. */
interface EnPantalla {
  readonly hotel: Hotel;
  readonly vez: number;
  readonly hecho: string | null;
}

function textoHecho({ modulo, origen, dias }: CortesiaEscrita): string {
  const hoy = hoyEnColombia();
  const como = origen === 'prueba' ? 'de prueba' : 'de regalo';
  return `Diste ${nombreModulo(modulo)} ${como} hasta el ${textoDia(ultimoDiaDe(dias, hoy), hoy)}`;
}

/** Dar módulos de prueba o de regalo a un hotel (#74), desde la consola de GesThorHotel. */
export function PaginaPruebas({
  alPendiente,
  puedeSeguir,
}: {
  readonly alPendiente: (pendiente: boolean) => void;
  /** Pregunta antes de perder lo escrito; `false` si la persona prefiere quedarse. */
  readonly puedeSeguir: () => boolean;
}) {
  const { buscar } = useCortesias();
  const [visto, setVisto] = useState<EnPantalla | null>(null);
  const mostrar = useCallback((hotel: Hotel, hecho: string | null) => {
    setVisto((antes) => ({ hotel, hecho, vez: (antes?.vez ?? 0) + 1 }));
  }, []);
  const busqueda = useMutation({
    mutationFn: buscar,
    // Mientras busca otro, el anterior no queda a mano: se le podría dar algo por error.
    onMutate: () => {
      setVisto(null);
      alPendiente(false);
    },
    onSuccess: (r) => {
      if (r.ok) mostrar(r.valor, null);
    },
  });
  const error = busqueda.data && !busqueda.data.ok ? busqueda.data.error : null;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Consola de GesThorHotel"
        titulo="Pruebas y regalos"
        descripcion="Dale a un hotel un módulo gratis por unos días. Al terminar conserva sus datos, en solo lectura."
      />
      <BuscarHotel
        buscando={busqueda.isPending}
        alBuscar={(nit) => {
          if (puedeSeguir()) busqueda.mutate(nit);
        }}
      />
      {error ? <AvisoError error={error} clave={busqueda.submittedAt} /> : null}
      {visto ? (
        <ZonaEnfocada key={visto.vez} className="space-y-6">
          {visto.hecho ? (
            <Aviso tono="exito" titulo={visto.hecho}>
              Abajo ves cómo quedó cada sede.
            </Aviso>
          ) : null}
          <FichaHotel hotel={visto.hotel} />
          <ParaDar
            hotel={visto.hotel}
            alPendiente={alPendiente}
            alDar={(hotel, dada) => {
              mostrar(hotel, textoHecho(dada));
            }}
          />
        </ZonaEnfocada>
      ) : null}
    </>
  );
}

function ParaDar(propiedades: Parameters<typeof FormularioCortesia>[0]) {
  if (propiedades.hotel.sedes.length === 0) {
    return (
      <Aviso tono="info" titulo="Este hotel no tiene sedes activas">
        Cuando active una, podrás darle un módulo.
      </Aviso>
    );
  }
  if (modulosParaDar().length === 0) {
    return (
      <Aviso tono="info" titulo="Todavía no hay módulos para dar">
        Todos los módulos opcionales están en camino. Cuando el primero esté listo, lo podrás dar
        aquí.
      </Aviso>
    );
  }
  return <FormularioCortesia {...propiedades} />;
}

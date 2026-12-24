import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoHabitaciones } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import type { AccesoListo } from '@/funcionalidades/acceso';
import type { PropiedadesElegirHuesped } from '@/funcionalidades/huespedes';
import { FrasesDeLaSede } from '@/funcionalidades/politicas';

import type { ErrorGrupo, PedidoGrupo } from '../../dominio/grupo';
import { textoEstadia } from '../../dominio/textos-reserva';
import { AvisoCambioPrecio } from '../aviso-cambio-precio';
import { textoConfirmar } from '../apartadas/textos-apartadas';
import { useLlevarAApartar } from '../apartadas/use-apartar';
import { noReembolsable } from '../textos-precio';
import { AvisoFallo, EnDuda } from './avisos-venta';
import { BarraGrupo } from './barra-grupo';
import { QueSeReserva } from './que-se-reserva';
import { PlanDelGrupo } from './plan-del-grupo';
import { type EmpresasDelHotel, SeccionResponsable } from './seccion-responsable';
import type { EnlacesDeVenta } from './seccion-habitaciones';
import type { GrupoExistente } from './use-borrador-grupo';
import { useVenderGrupo, type VentaDeGrupo } from './use-vender-grupo';

type DeLaRuta = EnlacesDeVenta &
  Pick<PropiedadesElegirHuesped, 'enlaceContacto' | 'claseEnlace' | 'alPendiente'>;

export interface PropiedadesVenderGrupo extends DeLaRuta {
  readonly sede: AccesoListo['sede'];
  readonly titulo: string;
  /** null: se crea uno nuevo. */
  readonly existente: GrupoExistente | null;
  readonly empresas: EmpresasDelHotel;
  readonly enlaceVolver: ReactNode;
  readonly enlaceGrupos: ReactNode;
  readonly enlaceGrupo: (grupoId: string) => ReactNode;
  /** A guardarlas sin venderlas, si todavía no confirman. Se lleva lo elegido. null si ya lo están. */
  readonly enlaceApartar: ((alTocar: () => void) => ReactNode) | null;
  readonly alQuedar: (grupoId: string) => void;
}

const DE_QUIEN_RESPONDE = {
  sinDatos: 'Sin datos de quien responde',
  buscar: 'Buscar a la persona',
  alConfirmar: 'Al reservar saldrán los números: dale el primero, con él encontrarán el grupo.',
};

/** Reservar varias habitaciones de una vez, o agregarle más a un grupo. Todas o ninguna. */
export function PaginaVenderGrupo({
  sede,
  titulo,
  existente,
  empresas,
  enlaceVolver,
  enlaceGrupos,
  enlaceGrupo,
  enlaceApartar,
  alQuedar,
  ...enlaces
}: PropiedadesVenderGrupo) {
  const grupo = useVenderGrupo(sede.sedeId, existente, alQuedar);
  const { borrador, venta, envio } = grupo;
  const llevarAApartar = useLlevarAApartar(sede.sedeId, existente);
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo={titulo}
        descripcion={
          existente?.lote
            ? textoConfirmar(existente.lote, venta.hoy)
            : 'Todas con las mismas fechas. Se reservan todas o ninguna. ¿Aún no confirman? Apártalas.'
        }
        acciones={
          borrador.enDuda
            ? null
            : enlaceApartar?.(() => {
                llevarAApartar(borrador);
              })
        }
      />
      {borrador.enDuda ? (
        <EnDuda
          resumen={<LoPedido pedido={borrador.enDuda} hoy={venta.hoy} />}
          promesa="No se reservará dos veces."
          siNoAparece={
            existente
              ? 'Si en el grupo no aparecen estas habitaciones'
              : 'Si en la lista de grupos no aparece'
          }
          {...{ envio, enlaceGrupos }}
          repetir={grupo.repetir}
          alDescartar={grupo.vaciar}
        />
      ) : (
        <Formulario
          {...enlaces}
          {...{ sede, existente, empresas, grupo }}
          enlaceGrupo={enlaceGrupo(existente?.grupoId ?? borrador.grupoId)}
        />
      )}
    </>
  );
}

const LoPedido = ({ pedido, hoy }: { readonly pedido: PedidoGrupo; readonly hoy: Fecha }) => (
  <>
    <p className="font-medium">
      {textoHabitaciones(pedido.habitaciones.length)} · {textoEstadia(pedido, hoy)}
    </p>
    <p>Total: {textoDinero(pedido.totalVisto)}</p>
  </>
);

const yaNoEstan = (causa: ErrorGrupo | undefined): boolean =>
  causa?.tipo === 'rechazada' &&
  (causa.rechazo === 'ya-liberadas' || causa.rechazo === 'apartadas-no-encontradas');

function Formulario({
  sede,
  existente,
  empresas,
  grupo,
  enlaceGrupo,
  ...enlaces
}: Pick<PropiedadesVenderGrupo, 'sede' | 'existente' | 'empresas'> &
  DeLaRuta & {
    readonly grupo: VentaDeGrupo;
    /** Al que ya había quedado, si lo dice la API. */
    readonly enlaceGrupo: ReactNode;
  }) {
  const { refPantalla, borrador, errores, venta } = grupo;
  const mensajes = Object.values(errores);
  // Volver a mandarlo daría lo mismo: solo queda mirar el grupo.
  if (yaNoEstan(grupo.envio.error?.causa)) {
    return <AvisoFallo grupo={grupo} enlaceGrupo={enlaceGrupo} />;
  }
  return (
    <div ref={refPantalla} className="@container space-y-6">
      <AvisoFallo grupo={grupo} enlaceGrupo={enlaceGrupo} />
      {mensajes.length > 1 ? <ResumenErrores mensajes={mensajes} formulario={refPantalla} /> : null}
      <div
        key={borrador.grupoId}
        className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @4xl:grid-cols-2"
      >
        <QueSeReserva {...enlaces} grupo={grupo} />
        <div className="space-y-6">
          {existente ? null : (
            <SeccionResponsable
              {...enlaces}
              textos={DE_QUIEN_RESPONDE}
              quien={borrador}
              error={errores.huesped}
              empresas={empresas}
              conPrecio
              alResponder={grupo.responder}
              alRegistrar={grupo.setRegistrando}
            />
          )}
          <PlanDelGrupo grupo={grupo} />
          <FrasesDeLaSede sedeId={sede.sedeId} noReembolsable={noReembolsable(borrador, venta)} />
        </div>
      </div>
      {venta.precio.cambio ? (
        <AvisoCambioPrecio cambio={venta.precio.cambio} alDecirlo={venta.precio.yaSeDijo} />
      ) : null}
      <BarraGrupo grupo={grupo} agregando={existente !== null} />
    </div>
  );
}

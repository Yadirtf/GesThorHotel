import { type ReactNode, useState } from 'react';

import { Nit } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { FichaCliente } from '../dominio/cliente';
import { hoyEnColombia, modulosParaDar } from '../dominio/cortesia';
import { CargaFallida } from './carga-fallida';
import { DialogoRetirar } from './dialogo-retirar';
import { HistorialCliente } from './historial-cliente';
import { SedesCliente } from './sedes-cliente';
import { textoPlan } from './textos-clientes';
import { aLaVista, useFicha, useReleerFicha } from './use-clientes';
import type { PorRetirar } from './use-retirar';

export interface PropiedadesPaginaCliente {
  readonly hotelId: string;
  /** Lo que se acaba de hacer en otra pantalla. */
  readonly hecho?: string | undefined;
  /** Lo que haya que decir primero, con el nombre del hotel. */
  readonly noticia?: (hotel: FichaCliente) => ReactNode;
  readonly accionEntrar?: (hotel: FichaCliente) => ReactNode;
  readonly enlaceVolver: ReactNode;
  readonly enlaceDar: ReactNode;
}

/** Un hotel: qué plan tiene, qué módulos usa cada sede y qué se le ha dado o retirado (#112). */
export function PaginaCliente({ hotelId, enlaceVolver, ...resto }: PropiedadesPaginaCliente) {
  const ficha = useFicha(hotelId);
  const { datos, causa } = aLaVista(ficha);
  const fallo = causa ? (
    <CargaFallida
      conLoDeAntes={datos !== undefined}
      error={causa}
      cargando={ficha.isFetching}
      alReintentar={() => void ficha.refetch()}
    />
  ) : null;
  return (
    <>
      {enlaceVolver}
      {datos ? (
        <Contenido ficha={datos} fallo={fallo} {...resto} />
      ) : (
        <>
          <EncabezadoPagina antetitulo="Consola de GesThorHotel" titulo="Cliente" />
          {fallo ?? <CargandoFichas etiqueta="Cargando el cliente" cantidad={2} alto="h-72" />}
        </>
      )}
    </>
  );
}

const nitLegible = (texto: string) => {
  const nit = Nit.deTexto(texto);
  return nit.ok ? nit.valor.aTextoLegible() : texto;
};

function Contenido({
  ficha,
  fallo,
  hecho,
  enlaceDar,
  noticia,
  accionEntrar,
}: { readonly ficha: FichaCliente; readonly fallo: ReactNode } & Pick<
  PropiedadesPaginaCliente,
  'hecho' | 'enlaceDar' | 'noticia' | 'accionEntrar'
>) {
  const hoy = hoyEnColombia();
  const releer = useReleerFicha(ficha.hotelId);
  const [porRetirar, setPorRetirar] = useState<PorRetirar | null>(null);
  const [aviso, setAviso] = useState({ texto: hecho, vez: 0 });
  return (
    <>
      {noticia?.(ficha)}
      <EncabezadoPagina
        antetitulo="Cliente"
        titulo={ficha.razonSocial}
        descripcion={<PlanYNit ficha={ficha} hoy={hoy} />}
        // Sin sedes activas no hay nada que mirar.
        acciones={ficha.sedes.length > 0 ? accionEntrar?.(ficha) : null}
      />
      {aviso.texto ? (
        <ZonaEnfocada key={aviso.vez}>
          <Aviso tono="exito" titulo={aviso.texto}>
            Abajo ves cómo quedó cada sede.
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      {fallo}
      <SedesCliente
        sedes={ficha.sedes}
        alRetirar={setPorRetirar}
        accion={<ParaDar haySedes={ficha.sedes.length > 0} enlaceDar={enlaceDar} />}
      />
      <HistorialCliente ficha={ficha} />
      {porRetirar ? (
        <DialogoRetirar
          hotel={ficha}
          {...porRetirar}
          alCerrar={() => {
            setPorRetirar(null);
          }}
          alReleer={releer}
          alRetirar={(texto) => {
            setPorRetirar(null);
            setAviso(({ vez }) => ({ texto, vez: vez + 1 }));
          }}
        />
      ) : null}
    </>
  );
}

const PlanYNit = ({
  ficha,
  hoy,
}: {
  readonly ficha: FichaCliente;
  readonly hoy: ReturnType<typeof hoyEnColombia>;
}) => (
  <>
    {textoPlan(ficha.plan, hoy)}
    <br />
    NIT {nitLegible(ficha.nit)}. Cliente desde el {textoDia(ficha.desde, hoy)}
  </>
);

function ParaDar({
  haySedes,
  enlaceDar,
}: {
  readonly haySedes: boolean;
  readonly enlaceDar: ReactNode;
}) {
  if (!haySedes) return null;
  if (modulosParaDar().length > 0) return enlaceDar;
  return (
    <p className="text-detalle text-texto-suave">
      Los módulos aparte todavía están en construcción. Cuando uno esté listo, lo podrás dar desde
      aquí.
    </p>
  );
}

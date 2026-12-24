import type { ReactNode } from 'react';

import { useMedio } from '@/compartido/ui/use-medio';
import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { hoyEnElHotel, type Reserva, textoFechas } from '@/funcionalidades/reservas';

import { debe, type Folio, sinCuenta } from '../dominio/folio';
import { Avisos } from './avisos-cuenta';
import { DialogoAnular } from './dialogo-anular';
import { DialogoConsumo } from './dialogo-consumo';
import { DialogoPago } from './dialogo-pago';
import { Renglones } from './renglones';
import { TarjetaSaldo } from './tarjeta-saldo';
import { cargos, pagos } from './textos-folio';
import { type Acciones, useAcciones } from './use-acciones';
import type { Cuenta } from './use-cuenta';

interface PropiedadesCuentaAbierta {
  readonly cuenta: Cuenta;
  readonly folio: Folio;
  readonly reserva: Reserva;
  readonly alPedirContrasena: (() => void) | null;
  readonly alAbrirPago: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  readonly enlaceReservas: ReactNode;
}

export function CuentaAbierta(propiedades: PropiedadesCuentaAbierta) {
  const { cuenta, folio, reserva, alPedirContrasena, alAbrirPago } = propiedades;
  const { reservaId, numero, huesped, tipo, cancelacion } = reserva;
  const acciones = useAcciones(cuenta, folio, alPedirContrasena ? null : alAbrirPago);
  const anticipo = esAnticipo(reserva);
  const ancha = useMedio('(min-width: 64rem)');
  // Sin nada que hacer, ni la barra ni su espacio.
  const botones =
    folio.admiteConsumos || debe(folio) ? <Botones {...propiedades} acciones={acciones} /> : null;
  const deQuien = `${huesped ?? 'Sin datos del huésped'} · Reserva ${numero}`;
  return (
    <>
      <EncabezadoPagina
        antetitulo={`Reserva ${numero}`}
        titulo={huesped ? `Cuenta de ${huesped}` : `Cuenta de la reserva ${numero}`}
        descripcion={`${tipo} · ${textoFechas(reserva, reserva.entrada)}${
          cancelacion ? (cancelacion.motivo === 'no-show' ? ' · No llegó' : ' · Cancelada') : ''
        }`}
      />
      <Avisos {...{ folio, acciones, anticipo }} enlaceReservas={propiedades.enlaceReservas} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
          {sinCuenta(folio) ? null : (
            <TarjetaSaldo folio={folio}>
              {alPedirContrasena && debe(folio) ? (
                <p className="text-detalle text-texto-suave">
                  Para registrar un {anticipo ? 'anticipo' : 'pago'} te pediremos tu contraseña.
                </p>
              ) : null}
              {ancha && botones ? (
                <div className="flex flex-col gap-3 *:whitespace-normal">{botones}</div>
              ) : null}
            </TarjetaSaldo>
          )}
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Contenido {...propiedades} alAnular={acciones.abrirAnular} />
          <EstadoLectura
            leidoEn={cuenta.lectura?.leidoEn ?? 0}
            fallo={falloDe(cuenta)}
            cargando={cuenta.cargando}
            enPausa={cuenta.enPausa}
            refrescar={cuenta.refrescar}
          />
        </div>
      </div>
      {ancha || !botones ? null : (
        <BarraAcciones fija className="mx-0 px-0 *:*:flex-1 *:*:whitespace-normal">
          {botones}
        </BarraAcciones>
      )}
      <Dialogos
        {...{ acciones, folio, reservaId, deQuien, anticipo }}
        autoriza={propiedades.puedeAnularPagos}
      />
    </>
  );
}

/** Lo que se paga antes de llegar. Si ya canceló, paga el cobro por cancelar. */
const esAnticipo = ({ cancelacion, entrada }: Reserva): boolean =>
  !cancelacion && hoyEnElHotel() < entrada;

function Dialogos({
  acciones: { consumo, pago, anular, porAnular, deAntes },
  autoriza,
  anticipo,
  ...de
}: Pick<Parameters<typeof DialogoPago>[0], 'folio' | 'reservaId' | 'deQuien'> & {
  readonly acciones: Acciones;
  readonly autoriza: boolean;
  readonly anticipo: boolean;
}) {
  return (
    <>
      {consumo.abierto ? (
        <DialogoConsumo anotar={consumo} concepto={deAntes?.concepto ?? ''} {...de} />
      ) : null}
      {pago.abierto ? <DialogoPago anotar={pago} {...{ deAntes, anticipo }} {...de} /> : null}
      {anular.abierto && porAnular ? (
        <DialogoAnular
          key={porAnular.id}
          anotar={anular}
          movimiento={porAnular}
          autoriza={autoriza}
          {...de}
        />
      ) : null}
    </>
  );
}

/** De qué se compone el saldo. */
function Contenido({
  folio,
  reserva,
  alPedirContrasena,
  puedeAnularPagos,
  alAnular,
}: PropiedadesCuentaAbierta & { readonly alAnular: Acciones['abrirAnular'] }) {
  const { cancelacion, entrada } = reserva;
  const noLlego = cancelacion?.motivo === 'no-show';
  const hay = (tipo: 'consumo' | 'pago') =>
    folio.movimientos.some((m) => m.tipo === tipo && !m.anulado);
  const conPin = alPedirContrasena !== null;
  return sinCuenta(folio) ? (
    <Aviso tono="info" titulo="No hay nada por cobrar">
      <p>{noLlego ? 'El huésped no llegó y no se cobra.' : 'La reserva se canceló sin cobro.'}</p>
    </Aviso>
  ) : (
    <>
      <Renglones
        titulo="Cargos"
        renglones={cargos(folio, noLlego)}
        vacio="No hay cargos."
        alAnular={conPin ? null : alAnular}
      />
      <Renglones
        titulo="Pagos"
        renglones={pagos(folio, entrada)}
        vacio="Aún no hay pagos."
        alAnular={conPin || !puedeAnularPagos ? null : alAnular}
      >
        {!conPin && !puedeAnularPagos && hay('pago') ? (
          <p className="text-detalle text-texto-suave">
            Si un pago quedó mal, pídele al dueño o al administrador que lo anule.
          </p>
        ) : null}
      </Renglones>
      {alPedirContrasena && (hay('consumo') || (puedeAnularPagos && hay('pago'))) ? (
        <p className="flex flex-wrap items-center gap-x-2 text-detalle text-texto-suave">
          Para anular algo, entra con tu contraseña.
          <Boton variante="fantasma" onClick={alPedirContrasena}>
            Entrar con contraseña
          </Boton>
        </p>
      ) : null}
    </>
  );
}

function falloDe({ lectura }: Cuenta): 'sin-conexion' | 'otro' | null {
  if (!lectura?.error) return null;
  return lectura.error === 'sin-conexion' ? 'sin-conexion' : 'otro';
}

function Botones({
  folio,
  reserva,
  alPedirContrasena,
  acciones: { abrirConsumo, abrirPago },
}: PropiedadesCuentaAbierta & { readonly acciones: Acciones }) {
  const seCobra = debe(folio);
  const hayPago = folio.movimientos.some(({ tipo, anulado }) => tipo === 'pago' && !anulado);
  return (
    <>
      {folio.admiteConsumos ? (
        <Boton variante={seCobra ? 'secundario' : 'primario'} onClick={abrirConsumo}>
          Agregar consumo
        </Boton>
      ) : null}
      {seCobra ? (
        <Boton onClick={alPedirContrasena ?? abrirPago}>
          {`Registrar ${hayPago ? 'otro ' : ''}${esAnticipo(reserva) ? 'anticipo' : 'pago'}`}
        </Boton>
      ) : null}
    </>
  );
}

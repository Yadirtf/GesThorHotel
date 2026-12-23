import { useMedio } from '@/compartido/ui/use-medio';
import { Aviso } from '@/compartido/ui/aviso';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoLectura } from '@/compartido/ui/estado-lectura';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import { type Reserva, textoFechas } from '@/funcionalidades/reservas';

import { debe, type Folio, sinCuenta } from '../dominio/folio';
import { cargos, pagos, textoSaldo } from './textos-folio';
import { AvisoIntento } from './aviso-intento';
import { useServicioFolios } from './contexto-folios';
import { DialogoConsumo } from './dialogo-consumo';
import { DialogoPago } from './dialogo-pago';
import { Renglones, TarjetaSaldo } from './partes-cuenta';
import { useAnotar } from './use-anotar';
import type { Cuenta } from './use-cuenta';

interface PropiedadesCuentaAbierta {
  readonly cuenta: Cuenta;
  readonly folio: Folio;
  readonly reserva: Reserva;
  readonly alPedirContrasena: (() => void) | null;
}

function useAcciones({ cuenta }: PropiedadesCuentaAbierta) {
  const { cargarConsumo, registrarPago } = useServicioFolios();
  const consumo = useAnotar(cuenta, cargarConsumo);
  const pago = useAnotar(cuenta, registrarPago);
  return {
    consumo,
    pago,
    abrirConsumo: () => {
      pago.olvidarHecho();
      consumo.abrir();
    },
    abrirPago: () => {
      consumo.olvidarHecho();
      pago.abrir();
    },
  };
}
type Acciones = ReturnType<typeof useAcciones>;

export function CuentaAbierta(propiedades: PropiedadesCuentaAbierta) {
  const { cuenta, folio, reserva, alPedirContrasena } = propiedades;
  const { reservaId, numero, huesped, tipo, cancelacion } = reserva;
  const acciones = useAcciones(propiedades);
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
      <Avisos {...{ folio, acciones }} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
          {sinCuenta(folio) ? null : (
            <TarjetaSaldo folio={folio}>
              {alPedirContrasena && debe(folio) ? (
                <p className="text-detalle text-texto-suave">
                  Para registrar un pago te pediremos tu contraseña.
                </p>
              ) : null}
              {ancha && botones ? (
                <div className="flex flex-col gap-3 *:whitespace-normal">{botones}</div>
              ) : null}
            </TarjetaSaldo>
          )}
        </div>
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <Contenido folio={folio} reserva={reserva} />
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
      <Dialogos {...{ acciones, folio, reservaId, deQuien }} />
    </>
  );
}

function Dialogos({
  acciones: { consumo, pago },
  ...de
}: Pick<Parameters<typeof DialogoPago>[0], 'folio' | 'reservaId' | 'deQuien'> & {
  readonly acciones: Acciones;
}) {
  return (
    <>
      {consumo.abierto ? <DialogoConsumo anotar={consumo} {...de} /> : null}
      {pago.abierto ? <DialogoPago anotar={pago} {...de} /> : null}
    </>
  );
}

/** De qué se compone el saldo. */
function Contenido({ folio, reserva }: Pick<PropiedadesCuentaAbierta, 'folio' | 'reserva'>) {
  const { cancelacion, entrada } = reserva;
  const noLlego = cancelacion?.motivo === 'no-show';
  return sinCuenta(folio) ? (
    <Aviso tono="info" titulo="No hay nada por cobrar">
      <p>{noLlego ? 'El huésped no llegó y no se cobra.' : 'La reserva se canceló sin cobro.'}</p>
    </Aviso>
  ) : (
    <>
      <Renglones titulo="Cargos" renglones={cargos(folio, noLlego)} vacio="No hay cargos." />
      <Renglones titulo="Pagos" renglones={pagos(folio, entrada)} vacio="Aún no hay pagos." />
    </>
  );
}

function falloDe({ lectura }: Cuenta): 'sin-conexion' | 'otro' | null {
  if (!lectura?.error) return null;
  return lectura.error === 'sin-conexion' ? 'sin-conexion' : 'otro';
}

function Botones({
  folio,
  alPedirContrasena,
  acciones: { abrirConsumo, abrirPago },
}: PropiedadesCuentaAbierta & { readonly acciones: Acciones }) {
  const seCobra = debe(folio);
  return (
    <>
      {folio.admiteConsumos ? (
        <Boton variante={seCobra ? 'secundario' : 'primario'} onClick={abrirConsumo}>
          Agregar consumo
        </Boton>
      ) : null}
      {seCobra ? <Boton onClick={alPedirContrasena ?? abrirPago}>Registrar pago</Boton> : null}
    </>
  );
}

/** Lo recién anotado, y lo que quedó sin saberse al cerrar su diálogo. */
function Avisos({ folio, acciones }: { readonly folio: Folio; readonly acciones: Acciones }) {
  const { consumo, pago, abrirConsumo, abrirPago } = acciones;
  const quedo = pago.hecho
    ? {
        id: pago.hecho.movimientoId,
        titulo: `Registramos el pago de ${textoDinero(pago.hecho.monto)}`,
      }
    : consumo.hecho
      ? { id: consumo.hecho.movimientoId, titulo: `Agregamos ${consumo.hecho.concepto}` }
      : null;
  return (
    <>
      {quedo ? (
        <ZonaEnfocada key={quedo.id}>
          <Aviso tono="exito" titulo={quedo.titulo}>
            <p>{textoSaldo(folio)}</p>
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      {(
        [
          ['pago', pago, abrirPago],
          ['consumo', consumo, abrirConsumo],
        ] as const
      ).map(([que, { intento, abierto, duda }, abrir]) =>
        !abierto && intento?.error && intento.dudaDesde !== null ? (
          <AvisoIntento
            key={que}
            {...{ que, duda, folio }}
            error={intento.error}
            accion={{ texto: duda ? 'Revisar y reintentar' : 'Volver a anotarlo', alTocar: abrir }}
          />
        ) : null,
      )}
    </>
  );
}

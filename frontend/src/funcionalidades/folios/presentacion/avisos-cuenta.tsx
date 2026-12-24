import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { estaDividida } from '../dominio/cuentas';
import { debe, type Folio } from '../dominio/folio';
import { AvisoIntento } from './aviso-intento';
import { textoSaldo } from './textos-folio';
import type { Acciones } from './use-acciones';

interface PropiedadesAvisos {
  readonly folio: Folio;
  readonly acciones: Acciones;
  /** Lo que se paga hoy es antes de llegar. */
  readonly anticipo: boolean;
  readonly enlaceReservas: ReactNode;
}

/** Lo recién hecho, y lo que quedó sin saberse al cerrar su diálogo. */
export function Avisos(propiedades: PropiedadesAvisos) {
  const { folio, acciones } = propiedades;
  const { consumo, pago, anular, dividir, porAnular } = acciones;
  const { abrirConsumo, abrirPago, abrirAnular, abrirDividir } = acciones;
  const quedo = loQueQuedo(acciones, folio, propiedades.anticipo);
  const pendientes = [
    { que: 'pago', accion: pago, abrir: abrirPago },
    { que: 'consumo', accion: consumo, abrir: abrirConsumo },
    { que: 'dividir', accion: dividir, abrir: abrirDividir },
    {
      que: porAnular?.tipo === 'pago' ? 'anular-pago' : 'anular-consumo',
      accion: anular,
      abrir: () => {
        if (porAnular) abrirAnular(porAnular);
      },
    },
  ] as const;
  return (
    <>
      {quedo ? (
        <ZonaEnfocada key={quedo.id}>
          <Aviso tono={quedo.anulado ? 'advertencia' : 'exito'} titulo={quedo.titulo}>
            <p>
              {quedo.anulado ? 'Ya no suma en la cuenta. ' : ''}
              {textoSaldo(folio)}
            </p>
            {quedo.anulacion ? <Siguiente {...propiedades} /> : null}
          </Aviso>
        </ZonaEnfocada>
      ) : null}
      {pendientes.map(({ que, accion: { intento, abierto, duda }, abrir }) =>
        !abierto && intento?.error && intento.dudaDesde !== null ? (
          <AvisoIntento
            key={que}
            {...{ que, duda, folio }}
            error={intento.error}
            accion={{
              texto: duda
                ? 'Revisar y reintentar'
                : que === 'pago' || que === 'consumo'
                  ? 'Volver a anotarlo'
                  : 'Volver a intentarlo',
              alTocar: abrir,
            }}
          />
        ) : null,
      )}
    </>
  );
}

/** Lo último primero: lo que se vuelve a anotar va después de anular. */
function loQueQuedo(
  { consumo, pago, anular, dividir, porAnular }: Acciones,
  folio: Folio,
  anticipo: boolean,
) {
  const { movimientos } = folio;
  if (dividir.hecho) {
    return {
      id: dividir.hecho.movimientoId,
      titulo: estaDividida(folio)
        ? 'Guardamos quién paga cada cosa'
        : 'Volvió a ser una sola cuenta',
    };
  }
  const anotado = pago.hecho ?? consumo.hecho;
  if (anotado) {
    const { movimientoId: id, monto } = anotado;
    const que =
      'concepto' in anotado
        ? anotado.concepto
        : `el ${anticipo ? 'anticipo' : 'pago'} de ${textoDinero(monto)}`;
    // Se perdió la respuesta, y al volver a leer otra persona ya lo había anulado.
    if (movimientos.some((m) => m.id === id && m.anulado)) {
      return { id, titulo: `Quedó anotado y después anularon ${que}`, anulado: true };
    }
    return { id, titulo: `${pago.hecho ? 'Registramos' : 'Agregamos'} ${que}` };
  }
  if (!anular.hecho || !porAnular) return null;
  const { id, concepto, monto } = porAnular;
  return {
    id: `anulado-${id}`,
    titulo: `Anulamos ${concepto ?? `el pago de ${textoDinero(monto)}`}`,
    anulacion: true,
  };
}

/** Casi siempre se anula para anotarlo bien: queda a un toque. */
function Siguiente({ folio, acciones, enlaceReservas }: PropiedadesAvisos) {
  const { anular, porAnular, corregir } = acciones;
  const motivo = anular.hecho?.motivo;
  if (motivo === 'otra-cuenta') {
    return (
      <div className="mt-1 space-y-3">
        <p>Anótalo en la reserva correcta.</p>
        {enlaceReservas}
      </div>
    );
  }
  const seCorrige = motivo === 'valor-equivocado' || motivo === 'medio-equivocado';
  if (!porAnular || !seCorrige) return null;
  if (!(porAnular.tipo === 'pago' ? debe(folio) : folio.admiteConsumos)) return null;
  return (
    <Boton
      variante="secundario"
      className="mt-3"
      onClick={() => {
        corregir(porAnular);
      }}
    >
      Anotarlo bien
    </Boton>
  );
}

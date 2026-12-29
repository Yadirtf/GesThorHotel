import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { EstadoDeCuenta } from '../dominio/estado-de-cuenta';
import { pagoDe } from '../dominio/pago-de-empresa';
import { AvisoIntento } from './aviso-intento';
import { type DeudaAqui, QUE_ANULA, textoQueda } from './textos-pago';
import type { Acciones } from './use-acciones';

interface PropiedadesAvisos {
  readonly estado: EstadoDeCuenta;
  readonly acciones: Acciones;
  readonly aqui: DeudaAqui;
}

/** Lo recién hecho, y lo que quedó sin saberse al cerrar su diálogo. */
export function Avisos(propiedades: PropiedadesAvisos) {
  const { acciones, aqui } = propiedades;
  const { pago, retencion, anular, porAnular, abrir, abrirAnular } = acciones;
  const pendientes = [
    {
      que: 'pago',
      accion: pago,
      retomar: () => {
        abrir('pago');
      },
    },
    {
      que: 'retencion',
      accion: retencion,
      retomar: () => {
        abrir('retencion');
      },
    },
    {
      que: QUE_ANULA[porAnular?.clase ?? 'pago'],
      accion: anular,
      retomar: () => {
        if (porAnular) abrirAnular(porAnular);
        // Su renglón está más atrás y aún no se ha traído: se repite el mismo pedido.
        else if (anular.intento) anular.enviar(anular.intento.pedido);
      },
    },
  ] as const;
  return (
    <>
      <Hecho {...propiedades} />
      {pendientes.map(({ que, accion: { intento, abierto, duda }, retomar }) =>
        !abierto && intento?.error && intento.dudaDesde !== null ? (
          <AvisoIntento
            key={que}
            {...{ que, duda, aqui }}
            error={intento.error}
            accion={{
              texto: duda ? 'Revisar y reintentar' : 'Volver a intentarlo',
              alTocar: retomar,
            }}
          />
        ) : null,
      )}
    </>
  );
}

/** Lo último primero: lo que se vuelve a registrar va después de anular. */
function Hecho({ estado, acciones, aqui }: PropiedadesAvisos) {
  const { pago, retencion, anular, porAnular, abrir, corregir } = acciones;
  const registrado = pago.hecho ?? retencion.hecho;
  if (registrado) {
    // Lo que quedó guardado manda sobre lo que se escribió.
    const suyo = pagoDe(estado, registrado.movimientoId);
    const esPago = (suyo?.clase ?? registrado.por.clase) === 'pago';
    const que = `${esPago ? 'el pago' : 'la retención'} de ${textoDinero((suyo ?? registrado).monto)}`;
    // Se perdió la respuesta, y al volver a leer otra persona ya lo había anulado.
    const anulado = suyo?.deshecho != null;
    const quedo = esPago
      ? 'Quedó registrado y después lo anularon'
      : 'Quedó registrada y después la anularon';
    return (
      <ZonaEnfocada key={registrado.movimientoId}>
        <Aviso
          tono={anulado ? 'advertencia' : 'exito'}
          titulo={anulado ? `${quedo}: ${que}` : `Registramos ${que}`}
        >
          <p>
            {textoQueda(aqui)}
            {esPago && !aqui.saldo.esCero() && !anulado ? ' ¿Te descontó un impuesto?' : null}
          </p>
          {aqui.saldo.esCero() || anulado ? null : (
            <Siguiente
              texto={esPago ? 'Registrar retención' : 'Registrar otra retención'}
              alTocar={() => {
                abrir('retencion');
              }}
            />
          )}
        </Aviso>
      </ZonaEnfocada>
    );
  }
  if (!anular.hecho || !porAnular) return null;
  const { clase, monto, id } = porAnular;
  const { motivo } = anular.hecho;
  const [la, lo] = clase === 'pago' ? ['el pago', 'lo'] : ['la retención', 'la'];
  const seCorrige =
    motivo === 'valor-equivocado' ||
    motivo === 'medio-equivocado' ||
    motivo === 'impuesto-equivocado';
  return (
    <ZonaEnfocada key={`anulado-${id}`}>
      <Aviso tono="exito" titulo={`Anulamos ${la} de ${textoDinero(monto)}`}>
        <p>
          {textoQueda(aqui)}
          {motivo === 'empresa-equivocada' ? ` Regístra${lo} en la empresa correcta.` : null}
        </p>
        {seCorrige ? (
          <Siguiente
            texto={`Registrar${lo} bien`}
            alTocar={() => {
              corregir({ ...porAnular, deshecho: { en: new Date(), porQuien: null, motivo } });
            }}
          />
        ) : null}
      </Aviso>
    </ZonaEnfocada>
  );
}

const Siguiente = ({
  texto,
  alTocar,
}: {
  readonly texto: string;
  readonly alTocar: () => void;
}) => (
  <Boton variante="secundario" className="mt-3" onClick={alTocar}>
    {texto}
  </Boton>
);

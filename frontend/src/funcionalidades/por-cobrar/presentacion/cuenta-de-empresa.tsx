import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { textoNit } from '@/compartido/ui/texto-nit';
import { useMedio } from '@/compartido/ui/use-medio';

import type { EstadoDeCuenta } from '../dominio/estado-de-cuenta';
import { Avisos } from './avisos-estado';
import { Contenido, type PropiedadesCuenta } from './contenido-estado';
import { DialogoAnular } from './dialogo-anular';
import { DialogoPago } from './dialogo-pago';
import { ResumenDeuda } from './resumen-deuda';
import type { DeudaAqui } from './textos-pago';
import { type Acciones, useAcciones } from './use-acciones';

export function CuentaDeEmpresa(propiedades: PropiedadesCuenta) {
  const { acceso, estado, leido } = propiedades;
  const { sede } = acceso;
  const acciones = useAcciones(estado);
  const ancha = useMedio('(min-width: 64rem)');
  const cobra = sede.permisos.includes('cartera.cobrar');
  const aqui = {
    empresa: leido.razonSocial,
    sede: sede.nombre,
    saldo: leido.saldoEnSede,
    enOtras: leido.saldo.restar(leido.saldoEnSede),
  };
  const variasSedes = acceso.acceso.sedes.length > 1;
  const registra = cobra && !leido.saldoEnSede.esCero();
  return (
    <>
      <EncabezadoPagina
        antetitulo="Estado de cuenta"
        titulo={leido.razonSocial}
        descripcion={
          <span className="flex flex-wrap items-center gap-2 tabular-nums">
            {textoNit(leido.nit)}
            {propiedades.enlaceEmpresa}
            {leido.archivada ? <InsigniaEstado tono="neutro">Archivada</InsigniaEstado> : null}
          </span>
        }
      />
      <Avisos {...{ acciones, aqui }} estado={leido} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 lg:sticky lg:top-[calc(var(--alto-barra)+2rem)] lg:col-start-2 lg:row-start-1">
          <ResumenDeuda estado={leido} sede={sede.nombre} variasSedes={variasSedes}>
            <NotaDeCobro {...{ cobra, leido }} sede={sede.nombre} />
            {registra ? (
              <div className="flex flex-col gap-3">
                <RegistrarRetencion acciones={acciones} />
                {ancha ? <RegistrarPago acciones={acciones} /> : null}
              </div>
            ) : null}
          </ResumenDeuda>
        </div>
        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
          <Contenido {...propiedades} {...{ acciones, ancha, variasSedes }} />
        </div>
      </div>
      {ancha || !registra ? null : (
        <BarraAcciones fija className="mx-0 px-0 *:*:flex-1">
          <RegistrarPago acciones={acciones} />
        </BarraAcciones>
      )}
      <Dialogos {...{ acciones, aqui }} companiaId={leido.companiaId} />
    </>
  );
}

const RegistrarRetencion = ({ acciones: { abrir } }: { readonly acciones: Acciones }) => (
  <Boton
    variante="secundario"
    className="py-2 whitespace-normal"
    onClick={() => {
      abrir('retencion');
    }}
  >
    Registrar retención
  </Boton>
);
const RegistrarPago = ({ acciones: { abrir } }: { readonly acciones: Acciones }) => (
  <Boton
    onClick={() => {
      abrir('pago');
    }}
  >
    Registrar pago
  </Boton>
);

/** Por qué no hay botones, si los echa de menos. */
function NotaDeCobro({
  cobra,
  leido: { saldo, saldoEnSede },
  sede,
}: {
  readonly cobra: boolean;
  readonly leido: EstadoDeCuenta;
  readonly sede: string;
}) {
  if (saldo.esCero() || (cobra && !saldoEnSede.esCero())) return null;
  return (
    <p className="text-detalle text-texto-suave">
      {cobra
        ? `En ${sede} no debe nada. Para registrar un pago de otra sede, cámbiate a ella.`
        : 'Los pagos los registra el dueño o el administrador.'}
    </p>
  );
}

/** El de lo que se está haciendo: uno a la vez. */
function Dialogos({
  acciones: { pago, retencion, anular, porAnular, deAntes },
  ...de
}: {
  readonly acciones: Acciones;
  readonly aqui: DeudaAqui;
  readonly companiaId: string;
}) {
  return (
    <>
      {pago.abierto ? <DialogoPago clase="pago" anotar={pago} {...{ deAntes }} {...de} /> : null}
      {retencion.abierto ? (
        <DialogoPago clase="retencion" anotar={retencion} {...{ deAntes }} {...de} />
      ) : null}
      {anular.abierto && porAnular ? (
        <DialogoAnular key={porAnular.id} anotar={anular} cual={porAnular} {...de} />
      ) : null}
    </>
  );
}

import { Aviso } from '@/compartido/ui/aviso';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import { MAX_CUENTAS } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import { CampoReparto } from './campo-reparto';
import { DialogoAnotar } from './dialogo-anotar';
import { nombreCuenta, textoSaldos } from './textos-cuentas';
import { textoFallo } from './textos-intento';
import { HOSPEDAJE, type Modo, type PropiedadesReparto, useReparto } from './use-reparto';

interface PropiedadesDialogoDividir extends PropiedadesReparto {
  readonly deQuien: string;
}

const CUANTAS = Array.from({ length: MAX_CUENTAS - 1 }, (_, i) => ({
  valor: String(i + 2),
  texto: `${i + 2} cuentas`,
}));

/** Quién paga cada cargo (#96): el hospedaje aparte, todo por partes iguales o cargo por cargo. */
export function DialogoDividir(propiedades: PropiedadesDialogoDividir) {
  const { anotar, folio, deQuien } = propiedades;
  const reparto = useReparto(propiedades);
  const { modo, dividida, cargos } = reparto;
  const hospedaje = folio.penalidad ? 'Cobro por cancelar' : 'Hospedaje';
  const hayAparte = cargos.some((c) => c.clave === HOSPEDAJE);
  const opciones: readonly { readonly valor: Modo; readonly texto: string }[] = [
    ...(hayAparte ? [{ valor: 'aparte' as const, texto: `${hospedaje} aparte` }] : []),
    { valor: 'iguales', texto: 'Partes iguales' },
    { valor: 'cargo', texto: 'Cargo por cargo' },
    ...(dividida ? [{ valor: 'una' as const, texto: 'Una sola cuenta' }] : []),
  ];
  return (
    <DialogoAnotar
      que="dividir"
      titulo={dividida ? 'Cambiar quién paga' : 'Dividir la cuenta'}
      deQuien={deQuien}
      pie={textoPie(modo, reparto.invertida)}
      boton={dividida ? 'Guardar cambios' : 'Dividir la cuenta'}
      enviando="Guardando…"
      anotar={anotar}
      folio={folio}
      yaNo={reparto.cambio ? textoFallo('dividir', 'reparto-cambio', folio) : null}
      alEnviar={reparto.confirmar}
    >
      {folio.trasladado.esCero() ? null : (
        <Aviso tono="info" titulo="Una parte ya está a cargo de la empresa">
          <p>Para cambiar quién la paga, primero hay que deshacerlo.</p>
        </Aviso>
      )}
      <GrupoOpciones
        titulo="¿Cómo la dividen?"
        enDos
        opciones={opciones}
        elegida={modo}
        alElegir={reparto.elegirModo}
        error={modo === null ? reparto.error : undefined}
      />
      <Detalle {...{ folio, reparto, hospedaje }} />
      <ComoQueda reparto={reparto} conTraslado={!folio.trasladado.esCero()} />
    </DialogoAnotar>
  );
}

type Reparto = ReturnType<typeof useReparto>;

function textoPie(modo: Modo | null, invertida: boolean): string {
  if (modo === 'una') return 'Puedes volver a dividirla después.';
  if (invertida) return 'Los consumos nuevos quedan en la Cuenta 1: después pásalos a la Cuenta 2.';
  return modo === 'iguales'
    ? 'Los consumos nuevos quedan en la Cuenta 1. Si también los comparten, vuelve a dividir al final.'
    : 'Puedes cambiarlo después. Los consumos nuevos quedan en la Cuenta 1.';
}

/** Lo que falta decir según cómo la dividen. */
function Detalle({
  folio,
  reparto,
  hospedaje,
}: {
  readonly folio: Folio;
  readonly reparto: Reparto;
  readonly hospedaje: string;
}) {
  const { modo, cuantas, cargos } = reparto;
  if (modo === 'aparte') {
    const elHospedaje = folio.penalidad ? 'el cobro por cancelar' : 'el hospedaje';
    return reparto.invertida ? (
      <p>
        La <strong>Cuenta 1</strong> paga {elHospedaje}, porque ya tiene pagos, y la{' '}
        <strong>Cuenta 2</strong>, los consumos.
      </p>
    ) : (
      <p>
        La <strong>Cuenta 1</strong> paga los consumos y la <strong>Cuenta 2</strong>, {elHospedaje}
        .
      </p>
    );
  }
  if (modo === null || modo === 'una') return null;
  const nombres = new Map(folio.movimientos.map((m) => [m.id, m.concepto ?? '']));
  return (
    <>
      <CampoSeleccion
        etiqueta="¿En cuántas cuentas?"
        opciones={CUANTAS}
        value={String(cuantas)}
        onChange={({ target }) => {
          reparto.elegirCuantas(Number(target.value));
        }}
      />
      {modo === 'cargo' && reparto.volvieron ? (
        <p role="status" className="font-medium">
          Lo que pagaban las cuentas que quitaste pasó a la Cuenta 1. Revísalo.
        </p>
      ) : null}
      {modo === 'cargo'
        ? cargos.map(({ clave, monto, porcentajes }) => (
            <CampoReparto
              // Al cambiar cuántas son, lo escrito a mano se vuelve a leer.
              key={`${clave}-${cuantas}`}
              que={clave === HOSPEDAJE ? hospedaje : (nombres.get(clave) ?? '')}
              {...{ monto, porcentajes, cuantas }}
              alCambiar={(partes) => {
                reparto.repartir(clave, partes);
              }}
            />
          ))
        : null}
    </>
  );
}

/** Cómo salir de un reparto que deja a una cuenta con más pagado que cargado. */
function consejo(modo: Modo, soloHospedaje: boolean): string {
  if (modo === 'cargo') return 'Pásale más cargos o súbele el porcentaje.';
  if (modo === 'una') return 'Si sus pagos se anotaron mal, anúlalos primero.';
  return modo === 'aparte' && soloHospedaje
    ? 'Déjale el hospedaje a esa cuenta. Cuando agregues consumos, pásalos a la otra.'
    : 'Elige «Cargo por cargo» y déjale más por pagar.';
}

/** El saldo de cada cuenta antes de guardarlo, o por qué no se puede. */
function ComoQueda({
  reparto,
  conTraslado,
}: {
  readonly reparto: Reparto;
  readonly conTraslado: boolean;
}) {
  const { modo, error, aFavor, quedan, cargos, revisar } = reparto;
  const [sobra] = aFavor;
  return (
    <>
      {modo && sobra ? (
        // Al confirmar recibe el foco: con muchos cargos queda lejos del botón.
        <div tabIndex={-1} data-invalido={revisar || undefined} className="outline-none">
          <Aviso
            tono="advertencia"
            titulo={
              modo === 'una'
                ? `No se puede: la ${nombreCuenta(sobra.numero)} ya tiene pagos`
                : `La ${nombreCuenta(sobra.numero)} ya pagó más de lo que le quedaría`
            }
          >
            <p>{consejo(modo, cargos.length === 1)}</p>
          </Aviso>
        </div>
      ) : null}
      {modo && error ? (
        <p
          role="alert"
          tabIndex={-1}
          data-invalido
          className="font-medium text-peligro outline-none"
        >
          {error}
        </p>
      ) : null}
      {/* Siempre está: un lector no anuncia lo que nace ya con texto. */}
      <p role="status" className="font-medium tabular-nums empty:hidden">
        {modo && !sobra ? `Así queda. ${textoSaldos(quedan, cargos, conTraslado)}` : null}
      </p>
    </>
  );
}

import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { type Envio, vistaDe } from '../dominio/bandeja';
import { textoPlan } from '../dominio/planes';
import type { Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { EnvioRechazado } from './envio-rechazado';

/** Cómo va una reserva recién pedida. Hasta que la API la confirme, no se da por hecha. */
export function AvisoEnvio({
  envio,
  hoy,
  hayOtra,
  alReintentar,
  alRetomar,
  alDescartar,
}: {
  readonly envio: Envio;
  readonly hoy: Fecha;
  /** Hay otra reserva a medio llenar. */
  readonly hayOtra: boolean;
  readonly alReintentar: () => void;
  readonly alRetomar: () => void;
  readonly alDescartar: () => void;
}) {
  const { estado, pedido, tipo } = envio;
  const { plan, compania } = envio.borrador;
  const estadia = (
    <>
      <p>
        {tipo} · {textoPersonas(pedido.personas)} · {textoEstadia(pedido, hoy)}
      </p>
      {compania ? <p>Empresa: {compania.razonSocial}</p> : null}
      {plan ? <p>Plan: {textoPlan(plan)}</p> : null}
    </>
  );
  if (estado.fase === 'quedo') {
    return <Quedo reserva={estado.reserva}>{estadia}</Quedo>;
  }
  // Con dos en espera, el nombre dice cuál es cuál.
  const resumen = (
    <>
      <p className="font-medium">{envio.borrador.huesped?.nombre ?? 'Sin datos del huésped'}</p>
      {estadia}
      <p>Total: {textoDinero(pedido.totalVisto)}</p>
    </>
  );
  if (estado.fase === 'rechazada') {
    return (
      <EnvioRechazado
        {...{ resumen, hayOtra, alRetomar, alDescartar }}
        rechazo={estado.rechazo}
        tipo={envio.tipo}
      />
    );
  }
  if (vistaDe(envio) === 'confirmando') {
    return (
      <Aviso tono="info" titulo="Confirmando la reserva…">
        <p>No cuelgues todavía: toma un momento.</p>
        {resumen}
      </Aviso>
    );
  }
  return (
    <SinConfirmar reintentando={estado.fase === 'enviando'} alReintentar={alReintentar}>
      {resumen}
    </SinConfirmar>
  );
}

function SinConfirmar({
  reintentando,
  alReintentar,
  children,
}: {
  readonly reintentando: boolean;
  readonly alReintentar: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Aviso tono="advertencia" titulo="Todavía no está confirmada">
      <p>Aún no recibimos respuesta. Lo seguimos intentando; no la des por hecha.</p>
      {children}
      <Boton variante="secundario" className="mt-3" cargando={reintentando} onClick={alReintentar}>
        {reintentando ? 'Reintentando…' : 'Reintentar ahora'}
      </Boton>
    </Aviso>
  );
}

function Quedo({
  reserva: { numero, huesped, total, cancelacion },
  children,
}: {
  readonly reserva: Reserva;
  readonly children: ReactNode;
}) {
  // El intento sin respuesta sí había quedado, y entretanto alguien la canceló.
  if (cancelacion) {
    return (
      <Aviso tono="advertencia" titulo={`La reserva ${numero} se creó, pero ya está cancelada`}>
        {children}
        <p>Si el huésped la necesita, créala otra vez.</p>
      </Aviso>
    );
  }
  return (
    <Aviso tono="exito" titulo={`Quedó la reserva ${numero}`}>
      {huesped ? <p>{huesped}</p> : null}
      {children}
      <p>Total: {textoDinero(total)}</p>
      <p className="font-medium">
        {huesped
          ? `Dale también el número: ${numero}.`
          : `Dale este número: ${numero}. Con él la encontrarán.`}
      </p>
    </Aviso>
  );
}

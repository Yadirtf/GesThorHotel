import type { Fecha } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { type Envio, vistaDe } from '../dominio/bandeja';
import type { Reserva } from '../dominio/reserva';
import { textoEstadia } from '../dominio/textos-reserva';
import { EnvioRechazado } from './envio-rechazado';

/** Cómo va una reserva recién pedida. Hasta que la API la confirme, no se da por hecha. */
export function AvisoEnvio({
  envio,
  hoy,
  alReintentar,
  alRetomar,
  alDescartar,
}: {
  readonly envio: Envio;
  readonly hoy: Fecha;
  readonly alReintentar: () => void;
  readonly alRetomar: () => void;
  readonly alDescartar: () => void;
}) {
  const { estado, pedido, tipo } = envio;
  const resumen = (
    <p>
      {tipo} · {textoPersonas(pedido.personas)} · {textoEstadia(pedido, hoy)}
    </p>
  );
  if (estado.fase === 'quedo') {
    return <Quedo reserva={estado.reserva}>{resumen}</Quedo>;
  }
  if (estado.fase === 'rechazada') {
    return (
      <EnvioRechazado
        {...{ resumen, alRetomar, alDescartar }}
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
    <Aviso tono="advertencia" titulo="Todavía no está confirmada">
      <p>No hay conexión con el hotel. Lo seguimos intentando; no la des por hecha.</p>
      {resumen}
      <Boton
        variante="secundario"
        className="mt-3"
        cargando={estado.fase === 'enviando'}
        onClick={alReintentar}
      >
        {estado.fase === 'enviando' ? 'Reintentando…' : 'Reintentar ahora'}
      </Boton>
    </Aviso>
  );
}

function Quedo({
  reserva: { numero, huesped, total },
  children,
}: {
  readonly reserva: Reserva;
  readonly children: ReactNode;
}) {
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

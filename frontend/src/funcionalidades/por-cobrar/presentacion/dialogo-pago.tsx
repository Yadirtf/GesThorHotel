import { useRef } from 'react';

import { AvisoSaldoCambio } from '@/compartido/ui/aviso-saldo-cambio';
import { Boton } from '@/compartido/ui/boton';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { cifrasDeDinero, textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import type { Clase } from '../dominio/pago-de-empresa';
import { MarcoPago } from './marco-pago';
import { type DeudaAqui, textoFallo } from './textos-pago';
import { type LoQueSeRegistra, OPCIONES, TEXTOS, useFormularioPago } from './use-formulario-pago';

const NADA = {
  titulo: 'Ya no debe nada en esta sede',
  detalle: 'Lo registró otro equipo. No se guardó nada más.',
};

/** Dinero que entregó la empresa, o un impuesto que descontó para pagarlo por aparte (#101). */
export function DialogoPago({ clase, anotar, aqui, companiaId, deAntes }: LoQueSeRegistra) {
  const textos = TEXTOS[clase];
  const { por, como, setComo, valor, visto, revisar, alEnviar } = useFormularioPago({
    ...{ clase, anotar, aqui, companiaId, deAntes },
  });
  return (
    <MarcoPago
      que={clase}
      {...{ anotar, aqui }}
      textos={{
        ...{ titulo: textos.titulo, pie: textos.pie, enviando: 'Registrando…' },
        boton: valor.monto ? `Registrar ${textoDinero(valor.monto)}` : textos.titulo,
      }}
      yaNo={aqui.saldo.esCero() ? NADA : null}
      listo={valor.monto !== null && por !== null && !visto.cambio}
      alEnviar={alEnviar}
    >
      <AvisoSaldoCambio saldo={visto} {...textoFallo(clase, 'deuda-cambio', aqui)} />
      {clase === 'retencion' ? (
        <p>
          Lo que la empresa te descontó para pagarlo como impuesto. Baja lo que debe, pero no es
          dinero que entró.
        </p>
      ) : null}
      <Cuanto
        {...{ textos, valor }}
        // Al retomar un intento, primero se lee qué pasó.
        conFoco={!anotar.intento}
        todo={clase === 'pago' ? aqui : null}
      />
      <GrupoOpciones
        titulo={textos.como}
        enDos
        opciones={OPCIONES[clase]}
        elegida={como}
        alElegir={setComo}
        error={revisar && !por ? textos.faltaComo : undefined}
      />
    </MarcoPago>
  );
}

function Cuanto({
  textos,
  valor,
  conFoco,
  todo,
}: {
  readonly textos: (typeof TEXTOS)[Clase];
  readonly valor: ReturnType<typeof useFormularioPago>['valor'];
  /** Un atajo, y no el valor puesto: lo más común es que la empresa descuente algo. */
  readonly todo: DeudaAqui | null;
  readonly conFoco: boolean;
}) {
  const campo = useRef<HTMLDivElement>(null);
  return (
    <div ref={campo}>
      <CampoDinero
        etiqueta={textos.cuanto}
        data-foco-inicial={conFoco ? '' : undefined}
        ayudaViva
        ayuda={valor.ayuda}
        cifras={valor.cifras}
        alCambiar={valor.setCifras}
        error={valor.error}
      />
      {todo && valor.cifras === '' ? (
        <Boton
          variante="fantasma"
          className="-ml-3"
          onClick={() => {
            valor.setCifras(cifrasDeDinero(todo.saldo));
            // El botón se va: el foco sigue en lo que llenó.
            campo.current?.querySelector('input')?.focus();
          }}
        >
          Pagó todo{todo.enOtras.esCero() ? '' : ` lo de ${todo.sede}`}: {textoDinero(todo.saldo)}
        </Boton>
      ) : null}
    </div>
  );
}

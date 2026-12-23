import { CATALOGO_VIGENTE as CATALOGO, type Modulo } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { Casilla } from '@/compartido/ui/casilla';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import { EN_CAMINO, FACTURA } from './textos-armador';
import type { PlanVivo } from './use-plan';

const OPCIONALES = CATALOGO.modulos.filter(
  (m) => m.tipo === 'opcional' && m.estado === 'disponible',
);

/** Lo que va siempre y lo que se puede sumar. */
export function ModulosPlan({
  vivo,
  enlaceLoQueViene,
}: {
  readonly vivo: PlanVivo;
  readonly enlaceLoQueViene: ReactNode;
}) {
  return (
    <>
      <p>Siempre incluido: habitaciones, precios, reservas, huéspedes y limpieza.</p>
      {OPCIONALES.map((m) => (
        <Opcional key={m.codigo} modulo={m} vivo={vivo} />
      ))}
      <p className="text-detalle text-texto-suave">
        Hay más módulos en camino. Aún no se pueden pedir ni suman al precio. {enlaceLoQueViene}
      </p>
    </>
  );
}

function Opcional({ modulo, vivo }: { readonly modulo: Modulo; readonly vivo: PlanVivo }) {
  const { codigo, nombre, precio } = modulo;
  const { plan } = vivo;
  const puesto = plan.some((s) => s.modulos.includes(codigo));
  return (
    <div className="space-y-2 rounded-control border border-borde p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Casilla
          etiqueta={nombre}
          className="font-semibold"
          checked={puesto}
          onChange={() => {
            vivo.cambiarModulo({ codigo, puesto: !puesto });
          }}
        />
        {EN_CAMINO.has(codigo) ? (
          <InsigniaEstado tono="neutro" icono="reloj">
            En camino
          </InsigniaEstado>
        ) : null}
      </div>
      <div className="space-y-1 text-detalle text-texto-suave">
        {precio.forma === 'fijo' ? <p>{textoDinero(precio.porSede)} al mes por sede.</p> : null}
        {EN_CAMINO.has(codigo) ? (
          <p>Todavía no se puede usar. Súmala para saber cuánto pagarías.</p>
        ) : null}
        {codigo === FACTURA ? (
          <p>Para facturar, tu hotel debe estar habilitado ante la DIAN.</p>
        ) : null}
      </div>
      {puesto && plan.length > 1 ? <EnQueSedes modulo={modulo} vivo={vivo} /> : null}
    </div>
  );
}

function EnQueSedes({
  modulo: { codigo, nombre },
  vivo,
}: {
  readonly modulo: Modulo;
  readonly vivo: PlanVivo;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">
        ¿En qué sedes?<span className="sr-only"> {nombre}</span>
      </legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-4">
        {vivo.plan.map(({ clave, modulos }, i) => {
          const puesto = modulos.includes(codigo);
          return (
            <Casilla
              key={clave}
              etiqueta={`Sede ${i + 1}`}
              checked={puesto}
              onChange={() => {
                vivo.cambiarModulo({ codigo, puesto: !puesto, clave });
              }}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

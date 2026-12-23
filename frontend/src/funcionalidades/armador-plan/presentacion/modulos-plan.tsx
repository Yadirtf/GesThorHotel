import type { Modulo, PlanOferta } from '@gesthor/catalogo';
import type { ReactNode } from 'react';

import { Casilla } from '@/compartido/ui/casilla';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { OpcionesDetalladas } from '@/compartido/ui/opciones-detalladas';

import { seElige, sumables } from '../dominio/eleccion';
import { FACTURA, nombreDe, nombresDeModulos } from './textos-armador';
import type { PlanVivo } from './use-plan';

/** Los planes para comparar y lo que se le puede sumar al elegido. */
export function ModulosPlan({
  vivo,
  enlaceLoQueViene,
}: {
  readonly vivo: PlanVivo;
  readonly enlaceLoQueViene: ReactNode;
}) {
  const { oferta, elegido } = vivo;
  const hayEnCamino = oferta.planes.some((p) => !seElige(oferta, p));
  const conFactura = oferta.planes.some((p) => p.modulos.includes(FACTURA));
  return (
    <>
      <p>Todos traen habitaciones, precios, reservas, huéspedes y limpieza.</p>
      <OpcionesDetalladas
        titulo="Elige un plan"
        elegida={elegido.planId}
        alElegir={vivo.elegir}
        opciones={oferta.planes.map((plan) => ({
          valor: plan.planId,
          titulo: plan.nombre,
          insignia: <Insignia plan={plan} listo={seElige(oferta, plan)} />,
          deshabilitada: !seElige(oferta, plan),
          detalle: <Detalle plan={plan} vivo={vivo} />,
          dato: textoDinero(plan.precioHabitacion),
          detalleDato: (
            <>
              <span className="block">por habitación al mes</span>
              <span className="block">mínimo {textoDinero(plan.minimoSede)} por sede</span>
            </>
          ),
        }))}
      />
      {sumables(oferta, elegido).map(({ modulo, precio }) => {
        const suelto = oferta.catalogo.buscar(modulo);
        return suelto ? (
          <Suelto key={modulo} modulo={suelto} precio={textoDinero(precio)} vivo={vivo} />
        ) : null;
      })}
      <div className="space-y-1 text-detalle text-texto-suave">
        {conFactura ? <p>Para facturar, tu hotel debe estar habilitado ante la DIAN.</p> : null}
        <p>
          {hayEnCamino ? 'Lo que está en camino todavía no se puede elegir. ' : null}
          {enlaceLoQueViene}
        </p>
      </div>
    </>
  );
}

function Insignia({ plan, listo }: { readonly plan: PlanOferta; readonly listo: boolean }) {
  if (!listo) {
    return (
      <InsigniaEstado tono="neutro" icono="reloj">
        En camino
      </InsigniaEstado>
    );
  }
  return plan.recomendado ? <InsigniaEstado tono="exito">Recomendado</InsigniaEstado> : null;
}

function Detalle({ plan, vivo }: { readonly plan: PlanOferta; readonly vivo: PlanVivo }) {
  const trae = nombresDeModulos(vivo.oferta.catalogo, plan.modulos);
  return (
    <>
      {plan.frase}
      {trae ? <span className="block text-detalle">Trae además: {trae}.</span> : null}
    </>
  );
}

function Suelto({
  modulo,
  precio,
  vivo,
}: {
  readonly modulo: Modulo;
  readonly precio: string;
  readonly vivo: PlanVivo;
}) {
  const { codigo, nombre } = modulo;
  const puesto = vivo.plan.some((s) => s.modulos.includes(codigo));
  return (
    <div className="space-y-2 rounded-control border border-borde p-4">
      <Casilla
        etiqueta={nombre}
        className="font-semibold"
        checked={puesto}
        onChange={() => {
          vivo.cambiarModulo({ codigo, puesto: !puesto });
        }}
      />
      <p className="text-detalle text-texto-suave">{precio} al mes por sede.</p>
      {puesto && vivo.plan.length > 1 ? <EnQueSedes modulo={modulo} vivo={vivo} /> : null}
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
              etiqueta={nombreDe(i + 1, vivo.nombres)}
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

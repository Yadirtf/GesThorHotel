import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import { useState } from 'react';

import { Casilla } from '@/compartido/ui/casilla';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';

import { alternarModulo } from '../dominio/oferta-editable';
import { estaEnCamino, listaModulos, nombreModulo } from './textos-consola';

const OPCIONALES = CATALOGO_VIGENTE.modulos.filter((m) => m.tipo === 'opcional');

/** Qué trae el plan además de lo de siempre. Lo que un módulo necesita se marca con él. */
export function CampoModulos({
  elegidos,
  error,
  alCambiar,
}: {
  readonly elegidos: readonly CodigoModulo[];
  readonly error: string | undefined;
  readonly alCambiar: (elegidos: readonly CodigoModulo[]) => void;
}) {
  const [arrastre, setArrastre] = useState('');
  const alternar = (codigo: CodigoModulo) => {
    const nuevos = alternarModulo(elegidos, codigo);
    const suma = nuevos.filter((m) => m !== codigo && !elegidos.includes(m));
    const quita = elegidos.filter((m) => m !== codigo && !nuevos.includes(m));
    setArrastre(
      suma.length > 0
        ? `${nombreModulo(codigo)} necesita ${listaModulos(suma)}: también quedó marcado.`
        : quita.length > 0
          ? `Sin ${nombreModulo(codigo)} no funciona ${listaModulos(quita)}: también se quitó.`
          : '',
    );
    alCambiar(nuevos);
  };
  return (
    <GrupoCampos
      titulo="¿Qué trae además?"
      ayuda="Todos los planes traen habitaciones, precios, reservas, huéspedes y limpieza."
      error={error}
    >
      <div className="grid gap-x-6 sm:grid-cols-2">
        {OPCIONALES.map(({ codigo, nombre }) => (
          <Casilla
            key={codigo}
            etiqueta={estaEnCamino({ modulos: [codigo] }) ? `${nombre} (en camino)` : nombre}
            checked={elegidos.includes(codigo)}
            onChange={() => {
              alternar(codigo);
            }}
          />
        ))}
      </div>
      <p aria-live="polite" className="text-detalle text-texto-suave">
        {arrastre}
      </p>
      {estaEnCamino({ modulos: elegidos }) ? (
        <p className="text-texto-suave">
          Trae módulos en camino: los hoteles lo verán con su precio, pero no podrán elegirlo hasta
          que estén listos.
        </p>
      ) : null}
    </GrupoCampos>
  );
}

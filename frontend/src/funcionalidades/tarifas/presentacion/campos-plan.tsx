import { Campo } from '@/compartido/ui/campo';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import type { ClasePlan } from '../dominio/clase-plan';

export function CampoNombre({
  clase,
  nombre,
  error,
  alCambiar,
  alSalir,
}: {
  readonly clase: ClasePlan;
  readonly nombre: string;
  readonly error: string | undefined;
  readonly alCambiar: (nombre: string) => void;
  readonly alSalir: () => void;
}) {
  return (
    <Campo
      etiqueta="Nombre"
      ayuda={
        clase === 'convenio'
          ? 'Corporativo, Agencias… Uno sirve para varias empresas.'
          : 'Con desayuno, Media pensión, No reembolsable…'
      }
      autoComplete="off"
      maxLength={40}
      aria-required
      value={nombre}
      error={error}
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
      onBlur={() => {
        // Pasar de largo no es un error todavía.
        if (nombre.trim()) alSalir();
      }}
    />
  );
}

export function AlCancelar({
  noReembolsable,
  error,
  alCambiar,
}: {
  readonly noReembolsable: boolean;
  readonly error: string | undefined;
  readonly alCambiar: (noReembolsable: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <GrupoOpciones
        titulo="¿Y si el huésped cancela?"
        error={error}
        opciones={[
          { valor: 'politicas', texto: 'Según las políticas' },
          { valor: 'no-reembolsable', texto: 'No reembolsable' },
        ]}
        elegida={noReembolsable ? 'no-reembolsable' : 'politicas'}
        alElegir={(valor) => {
          alCambiar(valor === 'no-reembolsable');
        }}
      />
      <p aria-live="polite" className="text-detalle text-texto-suave">
        {noReembolsable
          ? 'Quien cancela paga el 20\u00a0% del total desde que reserva, aunque avise con tiempo: es lo máximo que permite la ley. No paga si cancela el hotel, ni si reservó con 5 días o más de anticipación y se arrepiente en los 5 días hábiles siguientes, antes de llegar.'
          : 'Cancela gratis hasta cuando digan las políticas de la sede.'}
      </p>
    </div>
  );
}

/** Uno de convenio nunca se le ofrece a quien no viene por una empresa que lo tenga (#92). */
export function AQuienSeOfrece({
  clase,
  error,
  alCambiar,
}: {
  readonly clase: ClasePlan;
  readonly error: string | undefined;
  readonly alCambiar: (clase: ClasePlan) => void;
}) {
  return (
    <div className="space-y-3">
      <GrupoOpciones
        titulo="¿A quién se le ofrece?"
        error={error}
        opciones={[
          { valor: 'todos', texto: 'A todos' },
          { valor: 'convenio', texto: 'Solo a empresas con convenio' },
        ]}
        elegida={clase}
        alElegir={alCambiar}
      />
      <p aria-live="polite" className="text-detalle text-texto-suave">
        {clase === 'convenio'
          ? 'Después lo pones en la ficha de cada empresa o agencia. Al reservar, solo aparece si vienen por una de ellas.'
          : 'Recepción lo ve en cada reserva.'}
      </p>
    </div>
  );
}

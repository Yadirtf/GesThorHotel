import { LIMITES_OFERTA } from '@gesthor/catalogo';

import { Campo } from '@/compartido/ui/campo';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { ejemploAlMes } from '../dominio/cambios';
import { conPlan, type EstadoOferta, type PlanDelFormulario } from '../dominio/oferta-editable';
import type { FormularioConsola } from './use-formulario-consola';

type Vivo = FormularioConsola<PlanDelFormulario>;

export function CampoTexto({
  formulario: { escrito, errores, cambiar, alSalir },
  campo,
  etiqueta,
  ayuda,
}: {
  readonly formulario: Vivo;
  readonly campo: 'nombre' | 'frase';
  readonly etiqueta: string;
  readonly ayuda?: string;
}) {
  return (
    <Campo
      etiqueta={etiqueta}
      {...(ayuda ? { ayuda } : {})}
      autoComplete="off"
      maxLength={LIMITES_OFERTA[campo].maximo}
      aria-required
      value={escrito[campo]}
      error={errores[campo]}
      onChange={(e) => {
        const texto = e.target.value;
        cambiar((antes) => ({ ...antes, [campo]: texto }), [campo]);
      }}
      onBlur={() => {
        if (escrito[campo].trim()) alSalir([campo]);
      }}
    />
  );
}

const PRECIOS = [
  { campo: 'precioHabitacion', etiqueta: 'Precio por habitación al mes' },
  { campo: 'minimoSede', etiqueta: 'Mínimo por sede al mes' },
] as const;
const EJEMPLO = 20;

/** Los dos precios y, para saber si tienen sentido, cuánto pagaría un hotel. */
export function CamposPrecioPlan({
  formulario: { escrito, errores, cambiar, alSalir },
  estado,
  planId,
}: {
  readonly formulario: Vivo;
  readonly estado: EstadoOferta;
  readonly planId: string;
}) {
  // Con un nombre provisional: el ejemplo solo depende de los precios.
  const listo = conPlan(estado.borrador, planId, {
    ...escrito,
    nombre: 'Ejemplo',
    frase: 'Ejemplo',
  });
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {PRECIOS.map(({ campo, etiqueta }) => (
          <CampoDinero
            key={campo}
            etiqueta={etiqueta}
            ayuda="En pesos, sin IVA."
            aria-required
            cifras={escrito[campo]}
            error={errores[campo]}
            alCambiar={(cifras) => {
              // El mínimo se compara con el precio: al corregir uno, el otro se revisa de nuevo.
              cambiar((antes) => ({ ...antes, [campo]: cifras }), [campo, 'minimoSede']);
            }}
            onBlur={() => {
              if (escrito[campo] !== '') alSalir([campo]);
            }}
          />
        ))}
      </div>
      <p aria-live="polite" className="min-h-5 text-detalle text-texto-suave">
        {listo.ok
          ? `Un hotel de ${EJEMPLO} habitaciones pagaría ${textoDinero(ejemploAlMes(listo.valor, planId, EJEMPLO))} al mes, con IVA.`
          : null}
      </p>
    </div>
  );
}

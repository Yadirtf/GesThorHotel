import { Campo } from '@/compartido/ui/campo';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import type { Campos } from '../dominio/tarifas';
import type { AjustesEscritos } from '../dominio/validar-plan';
import type { TarifasListas } from './con-tarifas';
import { VistaPreviaPlan } from './vista-previa-plan';

/** Cuánto suma y cuánto descuenta un plan, con un ejemplo de una noche real. */
export function CamposAjustes({
  escritos,
  errores,
  alCambiar,
  alSalir,
  ...listas
}: TarifasListas & {
  readonly escritos: AjustesEscritos;
  readonly errores: Campos;
  readonly alCambiar: (cambio: Partial<AjustesEscritos>) => void;
  readonly alSalir: (campo: keyof AjustesEscritos) => void;
}) {
  return (
    <GrupoCampos
      titulo="¿Cómo cambia el precio?"
      ayuda="Llena uno o los dos."
      error={errores.ajustes}
    >
      <FilaCampos>
        <CampoDinero
          etiqueta="Suma por persona y noche"
          ayuda="Con impuestos incluidos. Los niños también cuentan."
          cifras={escritos.suplemento}
          error={errores.suplemento}
          alCambiar={(suplemento) => {
            alCambiar({ suplemento });
          }}
          onBlur={() => {
            alSalir('suplemento');
          }}
        />
        <Campo
          etiqueta="Descuento sobre la noche, en %"
          ayuda="Sin decimales, de 1 a 50. No descuenta lo que se suma por persona."
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          value={escritos.descuento}
          error={errores.descuento}
          onChange={(e) => {
            alCambiar({ descuento: e.target.value.replace(/\D/g, '') });
          }}
          onBlur={() => {
            alSalir('descuento');
          }}
        />
      </FilaCampos>
      <VistaPreviaPlan escritos={escritos} {...listas} />
    </GrupoCampos>
  );
}

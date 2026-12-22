import type { Resultado } from '@gesthor/dominio';

import { Campo } from '@/compartido/ui/campo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';

import { type ErrorTarifas, precioNormal, type Tarifas, type Temporada } from '../dominio/tarifas';
import type { TemporadaEscrita } from '../dominio/validar-temporada';
import { CamposNoches } from './campos-noches';
import { CamposPrecios } from './campos-precios';
import type { TarifasListas } from './con-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesFormularioTemporada extends TarifasListas {
  readonly sedeId: string;
  readonly inicial: () => TemporadaEscrita;
  readonly textoBoton: string;
  readonly guardar: (escrita: TemporadaEscrita) => Promise<Resultado<Temporada, ErrorTarifas>>;
  readonly alGuardar: (temporada: Temporada) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}

const textoNormal = (tarifas: Tarifas, tipoId: string): string => {
  const normal = precioNormal(tarifas, tipoId);
  return normal ? `Normal: ${textoDinero(normal)}` : 'Aún sin precio normal';
};

/** Una temporada: cómo se llama, qué noches son y cuánto vale la noche de cada tipo. */
export function FormularioTemporada({
  sedeId,
  tarifas,
  tipos,
  inicial,
  textoBoton,
  guardar,
  alGuardar,
  alPendiente,
}: PropiedadesFormularioTemporada) {
  const formulario = useFormularioTarifas({ sedeId, inicial, guardar, alGuardar, alPendiente });
  const { escrito: escrita, setEscrito, errores } = formulario;
  const cambiar = (cambio: Partial<TemporadaEscrita>) => {
    setEscrito((previa) => ({ ...previa, ...cambio }));
  };
  return (
    <MarcoFormulario
      etiqueta="Datos de la temporada"
      formulario={formulario}
      textoBoton={textoBoton}
    >
      <Campo
        etiqueta="Nombre"
        ayuda="Fin de año, Semana Santa, Puente de Reyes…"
        autoComplete="off"
        maxLength={60}
        aria-required
        value={escrita.nombre}
        error={errores.nombre}
        onChange={(e) => {
          cambiar({ nombre: e.target.value });
        }}
      />
      <CamposNoches
        desde={escrita.desde}
        hasta={escrita.hasta}
        hoy={tarifas.hoy}
        errores={errores}
        alCambiar={cambiar}
      />
      <GrupoCampos
        titulo="¿Cuánto vale la noche?"
        ayuda="Precio final por habitación, con impuestos incluidos. El que dejes vacío no cambia: sigue el normal."
        error={errores.precios}
      >
        <CamposPrecios
          tipos={tipos}
          escritos={escrita.precios}
          errores={errores}
          ayuda={(tipoId) => textoNormal(tarifas, tipoId)}
          alCambiar={(precios) => {
            cambiar({ precios });
          }}
        />
      </GrupoCampos>
    </MarcoFormulario>
  );
}

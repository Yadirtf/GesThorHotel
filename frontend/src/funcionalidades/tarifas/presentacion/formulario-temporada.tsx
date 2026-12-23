import type { Resultado } from '@gesthor/dominio';

import { Campo } from '@/compartido/ui/campo';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';

import { type ErrorTarifas, precioNormal, type Temporada } from '../dominio/tarifas';
import { type TemporadaEscrita, validarTemporada } from '../dominio/validar-temporada';
import { CampoEstanciaMinima } from './campo-estancia-minima';
import { CamposNoches } from './campos-noches';
import { CamposPrecios } from './campos-precios';
import type { TarifasListas } from './con-tarifas';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioTarifas } from './use-formulario-tarifas';

export interface PropiedadesFormularioTemporada extends TarifasListas {
  readonly sedeId: string;
  /** La guardada, o null al crear. */
  readonly previa: Temporada | null;
  readonly inicial: () => TemporadaEscrita;
  readonly textoBoton: string;
  readonly guardar: (escrita: TemporadaEscrita) => Promise<Resultado<Temporada, ErrorTarifas>>;
  readonly alGuardar: (temporada: Temporada) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}

const NOCHES = ['desde', 'hasta'];

/** Una temporada: cómo se llama, qué noches son, cuánto valen y cuántas se reservan como poco. */
export function FormularioTemporada({
  sedeId,
  tarifas,
  tipos,
  previa,
  inicial,
  textoBoton,
  guardar,
  alGuardar,
  alPendiente,
}: PropiedadesFormularioTemporada) {
  const formulario = useFormularioTarifas({
    sedeId,
    inicial,
    validar: (escrita) => {
      const leida = validarTemporada(escrita, previa, tarifas);
      return leida.ok ? {} : leida.error;
    },
    guardar,
    alGuardar,
    alPendiente,
  });
  const { escrito: escrita, errores, cambiar } = formulario;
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
          const nombre = e.target.value;
          cambiar((antes) => ({ ...antes, nombre }), ['nombre']);
        }}
      />
      <CamposNoches
        desde={escrita.desde}
        hasta={escrita.hasta}
        hoy={tarifas.hoy}
        errores={errores}
        alCambiar={(noches) => {
          cambiar((antes) => ({ ...antes, ...noches }), NOCHES);
        }}
        alSalir={() => {
          formulario.alSalir(NOCHES);
        }}
      />
      <PreciosTemporada tarifas={tarifas} tipos={tipos} formulario={formulario} />
      <MinimaTemporada formulario={formulario} />
    </MarcoFormulario>
  );
}

interface ConFormulario {
  readonly formulario: Pick<
    ReturnType<typeof useFormularioTarifas<TemporadaEscrita, Temporada>>,
    'escrito' | 'errores' | 'cambiar' | 'alSalir'
  >;
}

function MinimaTemporada({ formulario: { escrito, errores, cambiar } }: ConFormulario) {
  return (
    <CampoEstanciaMinima
      elegida={escrito.estanciaMinima}
      error={errores.estanciaMinima}
      alCambiar={(estanciaMinima) => {
        // Con un mínimo ya no faltan precios.
        cambiar((antes) => ({ ...antes, estanciaMinima }), ['estanciaMinima', 'precios']);
      }}
    />
  );
}

function PreciosTemporada({
  tarifas,
  tipos,
  formulario: { escrito, errores, cambiar, alSalir },
}: TarifasListas & ConFormulario) {
  return (
    <GrupoCampos
      titulo="¿Cuánto vale la noche?"
      ayuda="Precio final por habitación, con impuestos incluidos. El que dejes vacío no cambia: sigue el normal."
      error={errores.precios}
    >
      <CamposPrecios
        tipos={tipos}
        escritos={escrito.precios}
        errores={errores}
        normalDe={(tipoId) => precioNormal(tarifas, tipoId)}
        alCambiar={(siguiente, campos) => {
          cambiar((antes) => ({ ...antes, precios: siguiente(antes.precios) }), campos);
        }}
        alSalir={alSalir}
      />
    </GrupoCampos>
  );
}

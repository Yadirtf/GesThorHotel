import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  type SyntheticEvent,
  useRef,
  useState,
} from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Inventario, Lote } from '../dominio/inventario';
import type { LoteHecho } from '../dominio/numeros';
import { AvisoDeFallo } from './aviso-error-inventario';
import { type AlCambiar, CamposLugar, CamposRango } from './campos-agregar';
import { useCasosInventario } from './contexto-inventario';
import {
  erroresDeApi,
  erroresDeRango,
  type ErroresAgregar,
  erroresLocales,
} from './errores-agregar';
import { textoHabitaciones, textoTipo } from './textos-inventario';
import { type Borrador, useAgregar } from './use-agregar';
import { useAccionInventario } from './use-inventario';
import { VistaNumeros } from './vista-numeros';

export interface PropiedadesFormularioAgregar {
  readonly sedeId: string;
  readonly inventario: Inventario;
  readonly borrador: Borrador;
  readonly setBorrador: Dispatch<SetStateAction<Borrador>>;
  readonly enlaceOtroTipo: ReactNode;
  readonly alAgregar: (hecho: LoteHecho & { cantidad: number }) => void;
}

/** Valida, envía y reparte los errores en sus campos. */
function useEnviarAgregar(
  { sedeId, inventario, borrador, setBorrador, alAgregar }: PropiedadesFormularioAgregar,
  enfocarError: () => void,
) {
  const casos = useCasosInventario();
  const vivo = useAgregar(inventario, borrador, setBorrador);
  const [errores, setErrores] = useState<ErroresAgregar>({});
  const agregar = useAccionInventario(sedeId, (lote: Lote) => casos.agregar(lote));
  const marcar = (nuevos: ErroresAgregar) => {
    setErrores(nuevos);
    enfocarError();
  };
  const enviar = () => {
    const faltan = erroresLocales(vivo);
    if (Object.keys(faltan).length > 0) {
      marcar(faltan);
      return;
    }
    const { elegidas, lugar, desde, hasta } = vivo;
    agregar.mutate(vivo.lote(), {
      onSuccess: (r) => {
        if (r.ok) {
          alAgregar({ cantidad: elegidas.length, nombrePiso: lugar, desde, hasta });
        } else marcar(erroresDeApi(r.error, elegidas));
      },
    });
  };
  /** Cada error se borra al corregir su campo. */
  const alCambiar: AlCambiar =
    (poner, ...campos) =>
    (evento) => {
      poner(evento.target.value);
      setErrores((previos) =>
        Object.fromEntries(
          Object.entries(previos).filter(([c]) => !campos.includes(c as keyof ErroresAgregar)),
        ),
      );
    };
  const alSalirDeRango = () => {
    setErrores((previos) => ({ ...previos, ...erroresDeRango(vivo) }));
  };
  return { vivo, errores, agregar, enviar, alCambiar, alSalirDeRango };
}

/** Tipo, piso y rango; abajo se ve cada habitación antes de crearla. */
export function FormularioAgregar(propiedades: PropiedadesFormularioAgregar) {
  const refFormulario = useRef<HTMLFormElement>(null);
  const { vivo, errores, agregar, enviar, alCambiar, alSalirDeRango } = useEnviarAgregar(
    propiedades,
    () => {
      enfocarPrimerError(refFormulario.current);
    },
  );
  const { tipos, pisos } = propiedades.inventario;
  const elegido = tipos.find((t) => t.tipoId === vivo.tipoId);
  const n = vivo.elegidas.length;
  const texto = n > 0 ? `Agregar ${textoHabitaciones(n)}` : 'Agregar habitaciones';
  return (
    <Tarjeta aria-label="Habitaciones por agregar" className="space-y-6">
      <AvisoDeFallo resultado={agregar.data} clave={agregar.submittedAt} conFormulario />
      <form
        ref={refFormulario}
        noValidate
        onSubmit={(evento: SyntheticEvent<HTMLFormElement>) => {
          evento.preventDefault();
          enviar();
        }}
        className="space-y-6"
      >
        <div className="space-y-1">
          <CampoSeleccion
            etiqueta="Tipo de habitación"
            indicacion="Elige el tipo"
            opciones={tipos.map((t) => ({ valor: t.tipoId, texto: t.nombre }))}
            ayuda={elegido ? textoTipo(elegido) : undefined}
            ayudaViva
            aria-required
            value={vivo.tipoId}
            error={errores.tipo}
            onChange={alCambiar(vivo.setTipoId, 'tipo')}
          />
          {propiedades.enlaceOtroTipo}
        </div>
        <CamposLugar pisos={pisos} vivo={vivo} errores={errores} alCambiar={alCambiar} />
        <CamposRango vivo={vivo} errores={errores} alCambiar={alCambiar} alSalir={alSalirDeRango} />
        <VistaNumeros
          conError={Boolean(errores.desde ?? errores.hasta)}
          numeros={vivo.numeros}
          alAlternar={vivo.alternar}
        />
        <Boton type="submit" className="w-full sm:w-auto" cargando={agregar.isPending}>
          {agregar.isPending ? 'Agregando…' : texto}
        </Boton>
      </form>
    </Tarjeta>
  );
}

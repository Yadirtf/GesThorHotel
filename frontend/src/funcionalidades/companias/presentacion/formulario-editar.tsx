import { textoTelefono } from '@/compartido/dominio/textos-contacto';
import { Boton } from '@/compartido/ui/boton';
import { cifrasDeDinero } from '@/compartido/ui/dinero-escrito';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Compania } from '../dominio/companias';
import { type DatosEscritos, leerDatos } from '../dominio/validar-compania';
import {
  CampoRazonSocial,
  type PropiedadesCampos,
  SeccionContacto,
  SeccionCredito,
} from './campos-compania';
import { useCasosCompanias } from './contexto-companias';
import { MarcoFormulario } from './marco-formulario';
import { useFormularioCompania } from './use-formulario-compania';

const escribir = ({ razonSocial, correo, telefono, credito }: Compania): DatosEscritos => ({
  razonSocial,
  correo: correo ?? '',
  telefono: telefono ? textoTelefono(telefono) : '',
  conCredito: credito !== null,
  plazo: credito ? String(credito.plazoDias) : '',
  cupo: credito?.cupo ? cifrasDeDinero(credito.cupo) : '',
});

export function FormularioEditar({
  compania,
  puedeFiar,
  alPendiente,
  alGuardar,
  alRecargar,
}: {
  readonly compania: Compania;
  readonly puedeFiar: boolean;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (guardada: Compania) => void;
  /** Trae lo que guardó otra persona, en lugar de lo escrito aquí. */
  readonly alRecargar: () => void;
}) {
  const casos = useCasosCompanias();
  const formulario = useFormularioCompania<DatosEscritos>({
    inicial: () => escribir(compania),
    validar: (escritos) => {
      const leidos = leerDatos(escritos);
      return leidos.ok ? {} : leidos.error;
    },
    guardar: (escritos) => casos.editar(compania, escritos),
    alGuardar,
    alPendiente,
  });
  const { escrito, errores, cambiar, alSalir } = formulario;
  const campos: PropiedadesCampos = {
    escrito,
    errores,
    alCambiar: (cambio, cuales) => {
      cambiar((antes) => ({ ...antes, ...cambio }), cuales);
    },
    alSalir,
  };
  return (
    <MarcoFormulario
      formulario={formulario}
      textoBoton="Guardar cambios"
      accionDeError={(error) =>
        error.tipo === 'cambio-antes' ? (
          <Boton
            variante="secundario"
            className="h-auto max-w-full py-2 whitespace-normal"
            onClick={alRecargar}
          >
            Ver cómo quedó
          </Boton>
        ) : null
      }
    >
      <SeccionFormulario titulo="Datos para facturar">
        <CampoRazonSocial {...campos} />
      </SeccionFormulario>
      <SeccionContacto {...campos} />
      <SeccionCredito {...campos} acordado={compania.credito} puedeFiar={puedeFiar} />
    </MarcoFormulario>
  );
}

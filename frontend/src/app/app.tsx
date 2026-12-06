import './estilos/global.css';

import { useState } from 'react';

import { ErrorConfiguracion } from './componentes/error-configuracion';
import { crearDependencias } from './dependencias';
import { crearEnrutador, ProveedorEnrutador } from './enrutador/enrutador';
import { ProveedorConsultas } from './proveedores/proveedor-consultas';
import { ProveedorDependencias } from './proveedores/proveedor-dependencias';

const resultadoDependencias = crearDependencias(import.meta.env);

/** Composición de la aplicación: proveedores, dependencias inyectadas y enrutador. */
export function App() {
  const [enrutador] = useState(() => crearEnrutador());

  if (!resultadoDependencias.ok)
    return <ErrorConfiguracion mensaje={resultadoDependencias.error} />;

  return (
    <ProveedorConsultas>
      <ProveedorDependencias dependencias={resultadoDependencias.valor}>
        <ProveedorEnrutador enrutador={enrutador} />
      </ProveedorDependencias>
    </ProveedorConsultas>
  );
}

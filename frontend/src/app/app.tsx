// Fuentes servidas desde el propio dominio (la CSP solo permite font-src 'self').
import '@fontsource-variable/inter';
import '@fontsource-variable/fraunces';
import './estilos/global.css';

import { useState } from 'react';

import { ErrorConfiguracion } from './componentes/error-configuracion';
import { funcionalidadesRegistradas } from './composicion/funcionalidades-registradas';
import { crearDependencias } from './dependencias';
import { crearEnrutador, ProveedorEnrutador } from './enrutador/enrutador';
import { ProveedorConsultas } from './proveedores/proveedor-consultas';

const proveedorFuncionalidades = crearDependencias(import.meta.env, funcionalidadesRegistradas);

/** Composición de la aplicación: proveedores, funcionalidades inyectadas y enrutador. */
export function App() {
  const [enrutador] = useState(() => crearEnrutador());

  if (!proveedorFuncionalidades.ok)
    return <ErrorConfiguracion mensaje={proveedorFuncionalidades.error} />;

  const ProveedorFuncionalidades = proveedorFuncionalidades.valor;
  return (
    <ProveedorConsultas>
      <ProveedorFuncionalidades>
        <ProveedorEnrutador enrutador={enrutador} />
      </ProveedorFuncionalidades>
    </ProveedorConsultas>
  );
}

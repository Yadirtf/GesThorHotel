import { render, screen } from '@testing-library/react';
import { createContext, useContext, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { definirFuncionalidad } from '@/compartido/composicion';
import { crearAlmacenVisita } from '@/compartido/infraestructura/http/almacen-visita';
import { crearAlmacenSedeActiva } from '@/compartido/infraestructura/http/sede-activa';
import { crearAlmacenTokenAcceso } from '@/compartido/infraestructura/http/token-acceso';
import { fallo } from '@gesthor/dominio';

import { componerProveedores } from './componer-proveedores';

/** Funcionalidad de ejemplo: se suma sin editar ningún archivo de app/. */
function crearFuncionalidadEjemplo(nombre: string, orden: string[]) {
  const Contexto = createContext<string | null>(null);
  const fabrica = vi.fn(({ clienteHttp }: { clienteHttp: unknown }) => ({
    saludo: `hola desde ${nombre}`,
    tieneCliente: clienteHttp !== undefined,
  }));
  function Proveedor({
    dependencias,
    children,
  }: {
    readonly dependencias: ReturnType<typeof fabrica>;
    readonly children: ReactNode;
  }) {
    orden.push(nombre);
    return <Contexto value={dependencias.saludo}>{children}</Contexto>;
  }
  function Consumidor() {
    return <p>{useContext(Contexto)}</p>;
  }
  return { descriptor: definirFuncionalidad({ nombre, fabrica, Proveedor }), fabrica, Consumidor };
}

const contexto = {
  clienteHttp: {
    obtener: () => Promise.resolve(fallo({ tipo: 'red' as const })),
    enviar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
    reemplazar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
    actualizar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
    eliminar: () => Promise.resolve(fallo({ tipo: 'red' as const })),
  },
  tokenAcceso: crearAlmacenTokenAcceso(),
  sedeActiva: crearAlmacenSedeActiva(null),
  visita: crearAlmacenVisita(),
  retoHumano: null,
  abrirSocket: null,
};

describe('componerProveedores', () => {
  it('construye cada funcionalidad una vez, anida en orden e inyecta sus dependencias', () => {
    const orden: string[] = [];
    const a = crearFuncionalidadEjemplo('alfa', orden);
    const b = crearFuncionalidadEjemplo('beta', orden);
    const Proveedores = componerProveedores([a.descriptor, b.descriptor], contexto);

    const { rerender } = render(
      <Proveedores>
        <a.Consumidor />
        <b.Consumidor />
      </Proveedores>,
    );
    rerender(
      <Proveedores>
        <b.Consumidor />
      </Proveedores>,
    );

    expect(screen.getByText('hola desde beta')).toBeInTheDocument();
    expect(orden.slice(0, 2)).toEqual(['alfa', 'beta']);
    expect(a.fabrica).toHaveBeenCalledTimes(1);
    expect(b.fabrica).toHaveReturnedWith({ saludo: 'hola desde beta', tieneCliente: true });
  });

  it('sin funcionalidades solo devuelve los hijos', () => {
    const Proveedores = componerProveedores([], contexto);
    render(
      <Proveedores>
        <p>contenido</p>
      </Proveedores>,
    );
    expect(screen.getByText('contenido')).toBeInTheDocument();
  });

  it('da un nombre legible a cada proveedor compuesto', () => {
    const { descriptor } = crearFuncionalidadEjemplo('gamma', []);
    expect(descriptor.componer(contexto).displayName).toBe('Proveedor(gamma)');
  });
});

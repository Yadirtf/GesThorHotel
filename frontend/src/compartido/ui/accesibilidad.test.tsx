import { render } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { Campo } from './campo';
import { Dialogo } from './dialogo';
import { InsigniaEstado } from './insignia-estado';
import { Tabla } from './tabla';
import { Tarjeta } from './tarjeta';

/** Reglas de axe que dependen de estilos calculados: jsdom no los tiene. El contraste se prueba aparte. */
const SIN_ESTILOS = { rules: { 'color-contrast': { enabled: false } } };

async function violaciones(elemento: Element) {
  const resultado = await axe.run(elemento, SIN_ESTILOS);
  return resultado.violations.map((v) => `${v.id}: ${v.help}`);
}

describe('componentes base sin violaciones de accesibilidad (axe)', () => {
  it('formulario con campos, avisos, insignias y botones', async () => {
    const { container } = render(
      <main>
        <Tarjeta aria-label="Datos del huésped">
          <Campo etiqueta="Nombre" ayuda="Como aparece en el documento" required />
          <Campo etiqueta="Correo" type="email" error="Escribe un correo válido" />
          <Aviso tono="peligro" titulo="No se pudo guardar">
            Revisa los campos marcados.
          </Aviso>
          <Aviso tono="exito" titulo="Reserva creada" />
          <InsigniaEstado tono="advertencia">Pendiente</InsigniaEstado>
          <Boton>Guardar</Boton>
          <Boton variante="peligro">Anular</Boton>
        </Tarjeta>
      </main>,
    );
    expect(await violaciones(container)).toEqual([]);
  });

  it('tabla con datos y diálogo abierto', async () => {
    const { container } = render(
      <main>
        <Tabla
          titulo="Habitaciones"
          columnas={[
            { clave: 'numero', encabezado: 'Número', celda: (f: { n: string }) => f.n },
            { clave: 'estado', encabezado: 'Estado', celda: () => 'Libre' },
          ]}
          filas={[{ n: '101' }, { n: '102' }]}
          claveFila={(f) => f.n}
        />
        <Dialogo abierto alCerrar={() => undefined} titulo="Confirmar" descripcion="¿Seguro?">
          <p>Contenido</p>
        </Dialogo>
      </main>,
    );
    expect(await violaciones(container)).toEqual([]);
  });
});

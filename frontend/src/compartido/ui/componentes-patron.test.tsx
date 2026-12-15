import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BarraAcciones } from './barra-acciones';
import { DisposicionAcceso } from './disposicion-acceso';
import { EncabezadoPagina } from './encabezado-pagina';
import { Esqueleto, EsqueletoTexto } from './esqueleto';
import { EstadoVacio } from './estado-vacio';
import { Icono } from './iconos';
import { Pagina } from './pagina';
import { ProgresoFormulario } from './progreso-formulario';
import { SeccionFormulario } from './seccion-formulario';

describe('patrones de pantalla', () => {
  it('EncabezadoPagina pone un único h1 con su antetítulo, descripción y acciones', () => {
    render(
      <EncabezadoPagina
        antetitulo="Recepción"
        titulo="Llegadas de hoy"
        descripcion="Quién llega y a qué habitación."
        acciones={<button type="button">Nueva reserva</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Llegadas de hoy' })).toBeInTheDocument();
    expect(screen.getByText('Recepción')).toBeInTheDocument();
    expect(screen.getByText('Quién llega y a qué habitación.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nueva reserva' })).toBeInTheDocument();
  });

  it('EstadoVacio usa el nivel de título pedido e invita a la primera acción', () => {
    render(
      <EstadoVacio
        icono="cama"
        nivel={1}
        titulo="Aún no hay habitaciones"
        descripcion="Crea la primera para empezar a recibir reservas."
        accion={<button type="button">Crear habitación</button>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Aún no hay habitaciones' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear habitación' })).toBeInTheDocument();
  });

  it('Esqueleto es decorativo y EsqueletoTexto dibuja las líneas pedidas', () => {
    const { container } = render(
      <>
        <Esqueleto className="h-10" />
        <EsqueletoTexto lineas={4} />
      </>,
    );
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.h-4')).toHaveLength(4);
  });

  it('DisposicionAcceso muestra el panel de marca como contenido complementario', () => {
    render(
      <DisposicionAcceso
        lema="Tu hotel en orden"
        puntos={[{ icono: 'escudo', titulo: 'Tus datos', texto: 'Solo tuyos' }]}
      >
        <p>Formulario</p>
      </DisposicionAcceso>,
    );
    expect(screen.getByRole('complementary')).toHaveTextContent('Tu hotel en orden');
    expect(screen.getByText('Formulario')).toBeInTheDocument();
  });

  it('Pagina aplica el ancho pedido', () => {
    const { container } = render(<Pagina ancho="angosta">Hola</Pagina>);
    expect(container.firstChild).toHaveClass('max-w-2xl');
  });

  it('Icono con título se anuncia como imagen; sin título se oculta', () => {
    render(
      <>
        <Icono nombre="alerta" titulo="Atención" />
        <Icono nombre="check" data-testid="decorativo" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Atención' })).toBeInTheDocument();
    expect(screen.getByTestId('decorativo')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('patrones de formulario', () => {
  it('SeccionFormulario agrupa los campos con su título y descripción', () => {
    render(
      <SeccionFormulario numero={2} titulo="Tu cuenta" descripcion="Serás el dueño.">
        <input aria-label="Correo" />
      </SeccionFormulario>,
    );
    const grupo = screen.getByRole('group', { name: 'Tu cuenta' });
    expect(grupo).toHaveAccessibleDescription('Serás el dueño.');
    expect(screen.getByRole('heading', { level: 2, name: 'Tu cuenta' })).toBeInTheDocument();
  });

  it('BarraAcciones muestra el estado y las acciones, fija si se pide', () => {
    const { container } = render(
      <BarraAcciones fija estado="Guardado hace un momento">
        <button type="submit">Guardar</button>
      </BarraAcciones>,
    );
    expect(screen.getByText('Guardado hace un momento')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('sticky');
  });

  it('ProgresoFormulario dice cuánto falta y confirma cuando está completo', () => {
    const { rerender } = render(<ProgresoFormulario campos={9} pendientes={3} />);
    expect(screen.getByText('Faltan 3 datos')).toBeInTheDocument();
    rerender(<ProgresoFormulario campos={9} pendientes={1} />);
    expect(screen.getByText('Falta 1 dato')).toBeInTheDocument();
    rerender(<ProgresoFormulario campos={9} pendientes={0} />);
    expect(screen.getByText('Todo listo')).toBeInTheDocument();
  });
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { AGREGAR, conGrupos, G, GRUPO, grupoDe } from './datos-grupos';
import { dia } from './datos-calendario';
import { HOY, MANANA } from './datos-reservas';

const tocar = async (nombre: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: nombre }));
};
const RUTA = `/reservas/grupos/${G}/agregar`;

describe('Agregar habitaciones a un grupo', () => {
  it('trae sus fechas, no pide responsable y basta una', async () => {
    const { de, enrutador } = renderizarApp(RUTA, conGrupos());
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Agregar al grupo de Luz Marina Pérez',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Documento o celular')).not.toBeInTheDocument();
    await tocar('Agregar: Habitaciones, Familiar');
    await screen.findByText(/^1 habitación, con/);
    await tocar('Agregar al grupo');
    expect(await screen.findByText('Quedó 1 habitación, reserva 1044')).toBeInTheDocument();
    expect(de(AGREGAR)[0]).toMatchObject({
      parametros: { grupoId: G },
      cuerpo: { entrada: HOY, salida: MANANA, totalVisto: '320000.00' },
    });
    expect(de(AGREGAR)[0]?.cuerpo).not.toHaveProperty('responsableId');
    expect(enrutador.state.location.pathname).toBe(`/reservas/grupos/${G}`);
    const lista = screen.getByRole('list', { name: 'Reservas del grupo' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(3);
    expect(de(GRUPO).length).toBeGreaterThan(0);
  });

  it.each([
    ['grupo.tope_alcanzado', 'Un grupo tiene hasta 100 habitaciones'],
    ['reserva.precio_cambio', 'El precio cambió. No se reservó ninguna'],
    ['reserva.id_en_uso', 'Ya habían quedado'],
    ['reserva.huesped_no_disponible', 'Quien responde por el grupo retiró su autorización'],
    ['reserva.sede_inactiva', 'Esta sede está desactivada'],
  ])('si la API dice %s, lo explica y lo elegido sigue ahí', async (codigo, titulo) => {
    renderizarApp(RUTA, conGrupos({ [AGREGAR]: () => error(409, codigo) }));
    await tocar('Agregar: Habitaciones, Familiar');
    await screen.findByText(/^1 habitación, con/);
    await tocar('Agregar al grupo');
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    expect(await screen.findByText(/^1 habitación, con/)).toBeInTheDocument();
  });

  it('si ya están hospedados, empieza hoy y no el día que llegaron', async () => {
    const grupo = grupoDe();
    const enCurso = {
      ...grupo,
      reservas: grupo.reservas.map((r) => ({ ...r, entrada: dia(-3), salida: dia(2) })),
    };
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => exito(enCurso) }));
    expect(await screen.findByLabelText('Entrada')).toHaveValue(HOY);
    expect(screen.getByLabelText('Salida')).toHaveValue(dia(2));
    expect(screen.getByRole('link', { name: 'El grupo' })).toHaveAttribute(
      'href',
      `/reservas/grupos/${G}`,
    );
  });

  it('si no se pudo cargar el grupo lo dice y deja reintentar, sin mostrar el formulario', async () => {
    let respuesta: ReturnType<typeof error> | undefined = fallo({ tipo: 'red' as const });
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => respuesta ?? exito(grupoDe()) }));
    expect(await screen.findByText('No pudimos cargar el grupo')).toBeInTheDocument();
    expect(screen.queryByLabelText('Entrada')).not.toBeInTheDocument();
    respuesta = undefined;
    await tocar('Reintentar');
    expect(await screen.findByLabelText('Entrada')).toBeInTheDocument();
  });

  it('un grupo de otra sede no deja ni empezar', async () => {
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => error(404, 'grupo.no_encontrado') }));
    expect(await screen.findByText('No encontramos ese grupo')).toBeInTheDocument();
    expect(screen.queryByLabelText('Entrada')).not.toBeInTheDocument();
  });

  it('sin respuesta, manda a mirar el grupo y no la lista', async () => {
    renderizarApp(RUTA, conGrupos({ [AGREGAR]: () => fallo({ tipo: 'red' }) }));
    await tocar('Agregar: Habitaciones, Familiar');
    await screen.findByText(/^1 habitación, con/);
    await tocar('Agregar al grupo');
    expect(await screen.findByText('No sabemos si quedó')).toBeInTheDocument();
    expect(screen.getByText(/^Si en el grupo no aparecen/)).toBeInTheDocument();
  });
});

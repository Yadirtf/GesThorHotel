import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import { conConsola, GUARDAR, PLANES, PUBLICAR } from './datos-consola';
import { OFERTA } from './datos-oferta';

const LISTA = '/consola/planes';
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const accesible = async () => {
  expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
};
const nombres = () =>
  within(screen.getByRole('list', { name: /^Planes, en el orden/ }))
    .getAllByRole('link', { name: /^Editar / })
    .map((a) => a.getAttribute('aria-label')?.replace('Editar ', ''));
/** La publicación queda en camino hasta que la prueba la responda. */
function conEspera(manejadores: Manejadores) {
  const real = manejadores[PUBLICAR];
  let soltar: () => void = () => undefined;
  const espera = new Promise<void>((listo) => {
    soltar = listo;
  });
  manejadores[PUBLICAR] = (...datos) =>
    espera.then(() => real?.(...datos)) as unknown as ReturnType<Manejadores[string]>;
  return {
    responder: () => {
      soltar();
    },
  };
}
const dialogo = () => within(screen.getByRole('dialog'));

describe('Revisar y publicar (#219)', () => {
  const [esencial, ...otros] = OFERTA.planes;
  const caro = [{ ...esencial, precioHabitacion: '60000.00' }, ...otros] as typeof OFERTA.planes;
  const conCaro = () => conConsola({ borrador: { planes: caro, sueltos: OFERTA.sueltos } });

  it('muestra el antes y el ahora, avisa del posible cero de más y publica al confirmar', async () => {
    const { manejadores, api } = conCaro();
    const { de, enrutador } = renderizarApp(`${LISTA}/revisar`, manejadores);
    const usuario = userEvent.setup();
    expect(await screen.findByText(/Por habitación: \$\s6\.000 → \$\s60\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Esencial cambia de precio en más de la mitad/)).toBeInTheDocument();
    expect(
      screen.getByText(/Con factura y Vende en línea: se verán «En camino»/),
    ).toBeInTheDocument();
    await accesible();
    await usuario.click(screen.getByRole('button', { name: 'Publicar' }));
    expect(dialogo().getByText(/Quien ya contrató conserva su precio/)).toBeInTheDocument();
    expect(de(PUBLICAR)).toHaveLength(0);
    await usuario.click(dialogo().getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText(/^Precios publicados/)).toBeInTheDocument();
    expect(enrutador.state.location.pathname).toBe(LISTA);
    expect(api.publicada?.planes[0]?.precioHabitacion).toBe('60000.00');
    expect(
      await screen.findByRole('link', { name: 'Ver lo que ven los hoteles' }),
    ).toBeInTheDocument();
  });

  it('si otra pestaña cambió algo, no publica: muestra lo último para revisarlo otra vez', async () => {
    const { manejadores, api } = conCaro();
    renderizarApp(`${LISTA}/revisar`, manejadores);
    const usuario = userEvent.setup();
    await screen.findByText(/\$\s60\.000/);
    api.revision += 1;
    api.borrador = {
      ...api.borrador,
      planes: [{ ...esencial, precioHabitacion: '6500.00' }, ...otros] as typeof OFERTA.planes,
    };
    await usuario.click(screen.getByRole('button', { name: 'Publicar' }));
    await usuario.click(dialogo().getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('revísalo otra vez');
    expect(await screen.findByText(/→ \$\s6\.500/)).toBeInTheDocument();
    expect(api.publicada?.planes[0]?.precioHabitacion).toBe('6000.00');
  });

  it('mientras se publica, el diálogo no se puede cancelar', async () => {
    const { manejadores } = conCaro();
    const { responder } = conEspera(manejadores);
    renderizarApp(`${LISTA}/revisar`, manejadores);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Publicar' }));
    await usuario.click(dialogo().getByRole('button', { name: 'Publicar' }));
    await waitFor(() => {
      expect(dialogo().getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    });
    expect(dialogo().getByRole('button', { name: 'Cerrar' })).toBeDisabled();
    responder();
    expect(await screen.findByText(/^Precios publicados/)).toBeInTheDocument();
  });

  it.each([
    [401, 'sesion.invalida', 'Tu sesión terminó'],
    [429, 'solicitud.limite_cuenta', 'Espera un minuto.'],
    [500, 'interno', 'Algo salió mal de nuestro lado'],
  ])('explica un %i al publicar', async (estado, codigo, texto) => {
    renderizarApp(`${LISTA}/revisar`, {
      ...conCaro().manejadores,
      [PUBLICAR]: () => error(estado, codigo, 'Espera un minuto.'),
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Publicar' }));
    await usuario.click(dialogo().getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
  });

  it('con lo publicado ilegible avisa y deja editar y volver a publicar', async () => {
    const [plan] = OFERTA.planes;
    const vieja = {
      planes: [{ ...plan, modulos: ['ya-no-existe'] }] as typeof OFERTA.planes,
      sueltos: [{ modulo: 'ya-no-existe', precio: '10000.00' }],
    };
    renderizarApp(LISTA, conConsola({ publicada: vieja, borrador: vieja }).manejadores);
    expect(await screen.findByText(/los hoteles no ven precios/)).toBeInTheDocument();
    expect(nombres()).toEqual(['Esencial']);
    expect(screen.getByRole('link', { name: 'Revisar y publicar' })).toBeInTheDocument();
  });

  it('con el recomendado en camino no deja publicar y explica por qué', async () => {
    const planes = OFERTA.planes.map((p) => ({
      ...p,
      recomendado: p.planId === PLANES.conFactura,
    }));
    renderizarApp(
      `${LISTA}/revisar`,
      conConsola({ borrador: { planes, sueltos: [] } }).manejadores,
    );
    expect(await screen.findByText(/Recomienda otro/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument();
  });

  it('descartar deja el borrador como lo publicado', async () => {
    const { manejadores } = conCaro();
    const { de } = renderizarApp(`${LISTA}/revisar`, manejadores);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Descartar cambios' }));
    await usuario.click(dialogo().getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByText('Descartaste los cambios')).toBeInTheDocument();
    expect(await screen.findByText('Todo está publicado')).toBeInTheDocument();
    expect(de(GUARDAR)[0]?.cuerpo).toMatchObject({ planes: OFERTA.planes });
  });

  it('sin cambios no hay nada que publicar; la primera vez todo es nuevo', async () => {
    renderizarApp(`${LISTA}/revisar`, conConsola().manejadores);
    expect(await screen.findByText('No hay cambios por publicar')).toBeInTheDocument();
  });

  it('un rechazo de la API se muestra con su explicación', async () => {
    renderizarApp(`${LISTA}/revisar`, {
      ...conConsola({ publicada: null }).manejadores,
      [PUBLICAR]: () => error(409, 'oferta.ninguno_disponible', 'Falta un plan disponible'),
    });
    const usuario = userEvent.setup();
    expect(await screen.findAllByText('Nuevo')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Descartar cambios' })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Publicar' }));
    await usuario.click(dialogo().getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Falta un plan disponible.');
  });
});

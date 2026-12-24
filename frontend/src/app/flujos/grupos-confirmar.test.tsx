import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { AGREGAR, conGrupos, G, GRUPO, grupoDe, loteDe, segunPersonas } from './datos-grupos';
import { cotiza, COTIZAR, DOBLE, FAMILIAR, familiar, tipoDe } from './datos-reservas';

const RUTA = `/reservas/grupos/${G}/confirmar/b1`;
const conLote = (lote: object | null = loteDe(), reservas = 0) =>
  exito({ ...grupoDe(reservas), apartadas: lote ? [lote] : [] });
const tocar = async (nombre: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: nombre }));
};
const unaDoble = loteDe({ habitaciones: [{ tipoId: DOBLE, tipo: 'Doble', cuantas: 1 }] });

describe('Confirmar lo que un grupo tiene apartado', () => {
  it('desde el grupo se llega con todas elegidas y su precio, sin pedir fechas', async () => {
    const { de, enrutador } = renderizarApp(
      `/reservas/grupos/${G}`,
      conGrupos({ [GRUPO]: () => conLote() }),
    );
    await userEvent.click(
      await screen.findByRole('link', { name: 'Confirmar: 2 Doble y 1 Familiar' }),
    );
    expect(
      await screen.findByText('3 habitaciones para 6 personas, con impuestos incluidos.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Entrada')).not.toBeInTheDocument();
    expect(screen.getByText(/Las que no confirmen siguen apartadas hasta el/)).toBeInTheDocument();
    expect(screen.getByText('$ 680.000')).toBeInTheDocument();
    await tocar('Confirmar');
    expect(await screen.findByText(/^Quedaron 3 habitaciones/)).toBeInTheDocument();
    const { entrada, salida } = loteDe();
    expect(de(AGREGAR)[0]).toMatchObject({
      parametros: { grupoId: G },
      cuerpo: { bloqueoId: 'b1', entrada, salida, totalVisto: '680000.00' },
    });
    expect(enrutador.state.location.pathname).toBe(`/reservas/grupos/${G}`);
  });

  it('se pueden confirmar solo algunas, y nunca más de las apartadas', async () => {
    const { de } = renderizarApp(RUTA, conGrupos({ [GRUPO]: () => conLote() }));
    await screen.findByText(/^3 habitaciones para/);
    expect(screen.getByText(/2 apartadas/, { selector: 'li p' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar: Habitaciones, Doble' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await tocar('Quitar: Habitaciones, Familiar');
    await screen.findByText(/^2 habitaciones para/);
    await tocar('Confirmar');
    await screen.findByText(/^Quedaron 2 habitaciones/);
    const { habitaciones } = de(AGREGAR)[0]?.cuerpo as { habitaciones: { tipoId: string }[] };
    expect(habitaciones.map(({ tipoId }) => tipoId)).toEqual([DOBLE, DOBLE]);
  });

  it('se confirman aunque la sede esté llena o las noches no lleguen al mínimo', async () => {
    const llena = cotiza([tipoDe({ libres: 0 }), familiar({ libres: 0 })], [], 5);
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => conLote(), [COTIZAR]: llena }));
    expect(await screen.findByText(/^3 habitaciones para/)).toBeInTheDocument();
    expect(screen.queryByText(/^Mínimo/)).not.toBeInTheDocument();
  });

  it('en una habitación para una sola persona no se pregunta el precio de dos', async () => {
    const individual = cotiza([tipoDe({ capacidad: 1, total: '90000.00' })]);
    const { de } = renderizarApp(
      RUTA,
      conGrupos({ [GRUPO]: () => conLote(unaDoble), [COTIZAR]: individual }),
    );
    await screen.findByText(/^1 habitación para/);
    await tocar('Confirmar');
    await screen.findByText(/^Quedó 1 habitación/);
    expect(de(AGREGAR)[0]?.cuerpo).toMatchObject({ habitaciones: [{ personas: 1 }] });
  });

  it.each([
    ['bloqueo.ya_liberado', 'Ya no están apartadas'],
    ['bloqueo.no_encontrado', 'No encontramos esas habitaciones apartadas'],
  ])('si la API dice %s, lo explica y lleva al grupo', async (codigo, titulo) => {
    renderizarApp(
      RUTA,
      conGrupos({ [GRUPO]: () => conLote(), [AGREGAR]: () => error(409, codigo) }),
    );
    await screen.findByText(/^3 habitaciones para/);
    await tocar('Confirmar');
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el grupo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
  });

  it('si no alcanzan no dice que se vendieron: nadie más podía', async () => {
    renderizarApp(
      RUTA,
      conGrupos({ [GRUPO]: () => conLote(), [AGREGAR]: () => error(409, 'grupo.sin_cupo') }),
    );
    await screen.findByText(/^3 habitaciones para/);
    await tocar('Confirmar');
    expect(await screen.findByText(/^Alguien ya confirmó algunas/)).toBeInTheDocument();
    expect(screen.queryByText(/acaba de vender/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el grupo' })).toBeInTheDocument();
  });

  it('un tipo sin precio sigue apartado y se deja para después', async () => {
    const sinPrecio = familiar({ problema: 'sin-precio', total: null });
    const { de } = renderizarApp(
      RUTA,
      conGrupos({ [GRUPO]: () => conLote(), [COTIZAR]: cotiza([tipoDe(), sinPrecio]) }),
    );
    expect(await screen.findByText('Todavía no se puede confirmar: Familiar')).toBeInTheDocument();
    await tocar('Dejarla para después');
    await screen.findByText(/^2 habitaciones para/);
    await tocar('Confirmar');
    await screen.findByText(/^Quedaron 2 habitaciones/);
    expect(de(AGREGAR)).toHaveLength(1);
  });

  it('si a ninguno le han puesto precio, lo dice sin hablar de habitaciones libres', async () => {
    const nada = cotiza([
      tipoDe({ problema: 'sin-precio', total: null }),
      familiar({ problema: 'sin-precio', total: null }),
    ]);
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => conLote(), [COTIZAR]: nada }));
    expect(await screen.findByText(/^Siguen apartadas, pero no tienen precio/)).toBeInTheDocument();
    expect(screen.queryByText(/libres/)).not.toBeInTheDocument();
  });

  it('sin respuesta, repite lo mismo aunque el grupo ya no las muestre apartadas', async () => {
    let lote: object | null = loteDe();
    let cae = true;
    const { de } = renderizarApp(
      RUTA,
      conGrupos({
        [GRUPO]: () => conLote(lote, lote ? 0 : 3),
        [AGREGAR]: () => {
          lote = null;
          return cae ? fallo({ tipo: 'red' }) : conLote(null, 3);
        },
      }),
    );
    await screen.findByText(/^3 habitaciones para/);
    await tocar('Confirmar');
    expect(await screen.findByText('No sabemos si quedó')).toBeInTheDocument();
    cae = false;
    await tocar('Reintentar');
    expect(await screen.findByRole('list', { name: 'Reservas del grupo' })).toBeInTheDocument();
    expect(de(AGREGAR)[1]?.cuerpo).toEqual(de(AGREGAR)[0]?.cuerpo);
  });

  it('al volver por las que faltaban, empieza con esas y no con las ya confirmadas', async () => {
    let lote: object = loteDe();
    renderizarApp(
      RUTA,
      conGrupos({
        [GRUPO]: () => conLote(lote, 1),
        [COTIZAR]: segunPersonas(),
        [AGREGAR]: () => {
          lote = loteDe({ habitaciones: [{ tipoId: FAMILIAR, tipo: 'Familiar', cuantas: 1 }] });
          return conLote(lote, 2);
        },
      }),
    );
    await screen.findByText(/^3 habitaciones para/);
    await tocar('Quitar: Habitaciones, Familiar');
    await screen.findByText(/^2 habitaciones para/);
    await tocar('Confirmar');
    await userEvent.click(await screen.findByRole('link', { name: 'Confirmar: 1 Familiar' }));
    expect(await screen.findByText(/^1 habitación para/)).toBeInTheDocument();
    expect(screen.queryByText(/Ya no alcanzan/)).not.toBeInTheDocument();
  });

  it('si ya no están apartadas, lo dice y lleva al grupo', async () => {
    renderizarApp(RUTA, conGrupos({ [GRUPO]: () => conLote(null, 2) }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ya no están apartadas' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el grupo' })).toBeInTheDocument();
  });
});

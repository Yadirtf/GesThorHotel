import axe from 'axe-core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { error, renderizarApp } from './app-falsa';
import { BUSCAR, conCompanias, idDe, REGISTRAR, UNA, VIAJES } from './datos-companias';

const campo = (name: string) => screen.getByLabelText(name);
const boton = (name: string) => screen.getByRole('button', { name });
const lista = () => screen.findByRole('list', { name: 'Empresas' });
const abrir = () => screen.findByLabelText('Razón social');
/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const sinHallazgos = async () => {
  expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
};

describe('Empresas y agencias: la lista (#92)', () => {
  it('sin ninguna invita a registrar; con ellas dice NIT, crédito y contacto', async () => {
    renderizarApp('/empresas', conCompanias([]));
    expect(await screen.findByText('Aún no hay empresas')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Registrar una empresa' })).toHaveLength(1);
    await sinHallazgos();
    cleanup();
    const alSalir = { ...VIAJES, companiaId: idDe(2), razonSocial: 'Gas S.A.', credito: null };
    renderizarApp('/empresas', conCompanias([VIAJES, alSalir]));
    const fichas = within(await lista()).getAllByRole('listitem');
    expect(fichas[0]).toHaveTextContent(
      /NIT 900\.373\.913-4Crédito a 30 días · Tope \$\s5\.000\.000pagos@viajes\.com · 300 123 4567/,
    );
    expect(fichas[1]).toHaveTextContent('Paga al salir');
    expect(screen.queryByLabelText('Buscar por nombre o NIT')).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Archivadas' })).not.toBeInTheDocument();
    await sinHallazgos();
  });

  it('desde 9 se busca, y borrar lo escrito vuelve a todas', async () => {
    const nueve = Array.from({ length: 9 }, (_, i) => ({
      ...VIAJES,
      companiaId: idDe(i + 1),
      razonSocial: `Agencia ${i + 1}`,
    }));
    const { de } = renderizarApp('/empresas', conCompanias(nueve));
    await lista();
    await userEvent.type(campo('Buscar por nombre o NIT'), 'agencia 7');
    await waitFor(async () => {
      expect(within(await lista()).getAllByRole('listitem')).toHaveLength(1);
    });
    expect(screen.getByText('1 empresa')).toBeInTheDocument();
    // No se pregunta en cada tecla: son datos de contacto y la API tiene tope.
    expect(de(BUSCAR).length).toBeLessThanOrEqual(3);
    // Al volver de una empresa, la búsqueda sigue puesta.
    await userEvent.click(screen.getByRole('link', { name: 'Editar Agencia 7' }));
    await abrir();
    await userEvent.click(screen.getByRole('link', { name: 'Empresas y agencias' }));
    await waitFor(() => {
      expect(campo('Buscar por nombre o NIT')).toHaveValue('agencia 7');
    });
    await userEvent.type(campo('Buscar por nombre o NIT'), 'x');
    expect(await screen.findByText('Ninguna empresa coincide')).toBeInTheDocument();
    await userEvent.clear(campo('Buscar por nombre o NIT'));
    await waitFor(async () => {
      expect(within(await lista()).getAllByRole('listitem')).toHaveLength(9);
    });
  });

  it('sin internet se puede reintentar; sin permiso dice a quién pedirle', async () => {
    let caida = true;
    const api = conCompanias([VIAJES]);
    renderizarApp('/empresas', {
      ...api,
      [BUSCAR]: (cuerpo, ...resto) =>
        caida ? error(500) : (api[BUSCAR]?.(cuerpo, ...resto) ?? error(404)),
    });
    await screen.findByText('Algo salió mal de nuestro lado');
    caida = false;
    await userEvent.click(boton('Reintentar'));
    expect(await lista()).toBeInTheDocument();
    cleanup();
    const { de } = renderizarApp('/empresas', conCompanias([VIAJES], ['reservas.gestionar']));
    expect(await screen.findByText('Las empresas las maneja el administrador')).toBeInTheDocument();
    expect(de(BUSCAR)).toHaveLength(0);
  });
});

describe('Registrar una empresa', () => {
  it('marca lo que falta, enseña el NIT completo y la registra con su crédito', async () => {
    const { de } = renderizarApp('/empresas/nueva', conCompanias([]));
    await abrir();
    await userEvent.click(boton('Registrar empresa'));
    await waitFor(() => {
      expect(campo('NIT')).toHaveFocus();
    });
    expect(screen.getByText('Hay 3 datos por corregir')).toBeInTheDocument();
    expect(screen.getAllByText(/^Escribe el correo o el teléfono/)).toHaveLength(2);
    await userEvent.type(campo('NIT'), '900373913');
    expect(screen.getByText(/^NIT 900\.373\.913-4\./)).toBeInTheDocument();
    await userEvent.type(campo('Razón social'), ' Viajes  del Putumayo ');
    await userEvent.type(campo('Teléfono'), '300 123 4567');
    expect(screen.queryByText(/^Escribe el correo o el teléfono/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Sí, paga después' }));
    await userEvent.click(boton('Registrar empresa'));
    expect(screen.getByText('Escribe cuántos días le das, entre 1 y 90.')).toBeInTheDocument();
    expect(de(REGISTRAR)).toHaveLength(0);
    await userEvent.type(campo('¿Cuántos días le das?'), '30');
    await userEvent.type(campo('Tope (opcional)'), '5000000');
    await sinHallazgos();
    await userEvent.click(boton('Registrar empresa'));
    expect(await screen.findByText('Registraste Viajes del Putumayo')).toBeInTheDocument();
    expect(de(REGISTRAR)[0]?.cuerpo).toMatchObject({
      nit: '900373913',
      razonSocial: 'Viajes del Putumayo',
      correo: null,
      telefono: '+573001234567',
      credito: { plazoDias: 30, cupo: '5000000.00' },
    });
  });

  it('si ese NIT ya está, lleva a la que lo tiene, también archivada', async () => {
    for (const archivada of [false, true]) {
      renderizarApp('/empresas/nueva', {
        ...conCompanias([{ ...VIAJES, archivada }]),
        [REGISTRAR]: () => error(409, archivada ? 'compania.nit_archivada' : 'compania.nit_en_uso'),
      });
      await abrir();
      await userEvent.type(campo('NIT'), '900373913-4');
      await userEvent.type(campo('Razón social'), 'Viajes');
      await userEvent.type(campo('Correo'), 'pagos@viajes.com');
      await userEvent.click(boton('Registrar empresa'));
      expect(
        await screen.findByText(
          archivada ? 'Ya la tienes, pero está archivada' : 'Ya tienes una empresa con ese NIT',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Ver Viajes del Putumayo S.A.S.' })).toHaveAttribute(
        'href',
        `/empresas/${VIAJES.companiaId}`,
      );
      cleanup();
    }
  });
});

describe('Cambiar una empresa', () => {
  const RUTA = `/empresas/${VIAJES.companiaId}`;

  it('manda solo lo que cambió, con la versión que se vio', async () => {
    const { de } = renderizarApp(RUTA, conCompanias([VIAJES]));
    await abrir();
    expect(campo('Tope (opcional)')).toHaveValue('5.000.000');
    await userEvent.click(screen.getByRole('radio', { name: 'No, paga al salir' }));
    await userEvent.click(boton('Guardar cambios'));
    expect(
      await screen.findByText('Guardaste los datos de Viajes del Putumayo S.A.S.'),
    ).toBeInTheDocument();
    expect(de(`PATCH ${UNA}`)[0]?.cuerpo).toEqual({ version: 1, credito: null });
  });

  it('si otra persona la cambió antes, no la pisa y deja ver cómo quedó', async () => {
    let actual = VIAJES;
    renderizarApp(RUTA, {
      ...conCompanias([VIAJES]),
      [`GET ${UNA}`]: () => ({ ok: true, valor: actual }),
      [`PATCH ${UNA}`]: () => error(409, 'compania.version_vieja'),
    });
    await userEvent.type(await abrir(), ' Ltda');
    await userEvent.click(boton('Guardar cambios'));
    await screen.findByText('Alguien más cambió esta empresa mientras la editabas');
    actual = { ...VIAJES, razonSocial: 'Viajes Nuevos S.A.S.', version: 2 };
    await userEvent.click(boton('Ver cómo quedó'));
    await waitFor(() => {
      expect(campo('Razón social')).toHaveValue('Viajes Nuevos S.A.S.');
    });
  });

  it('se archiva sin preguntar y se deshace desde la lista', async () => {
    const { de } = renderizarApp(RUTA, conCompanias([VIAJES]));
    await abrir();
    await userEvent.click(boton('Archivar empresa'));
    expect(await screen.findByText('Archivaste Viajes del Putumayo S.A.S.')).toBeInTheDocument();
    expect(await screen.findByText('Aún no hay empresas activas')).toBeInTheDocument();
    // Un doble toque no debe deshacer lo hecho.
    await new Promise((listo) => setTimeout(listo, 450));
    await userEvent.click(boton('Deshacer'));
    expect(await lista()).toBeInTheDocument();
    expect(
      screen.getByText('Viajes del Putumayo S.A.S. vuelve a estar activa'),
    ).toBeInTheDocument();
    expect(de(`POST ${UNA}/reactivar`)).toHaveLength(1);
  });

  it('con cambios sin guardar pregunta antes de archivar', async () => {
    const { de } = renderizarApp(RUTA, conCompanias([VIAJES]));
    await userEvent.type(await abrir(), ' Ltda');
    await userEvent.click(boton('Archivar empresa'));
    expect(screen.getByText('¿Archivar sin guardar tus cambios?')).toBeInTheDocument();
    expect(de(`POST ${UNA}/archivar`)).toHaveLength(0);
    await userEvent.click(boton('Archivar sin guardarlos'));
    expect(await screen.findByText('Archivaste Viajes del Putumayo S.A.S.')).toBeInTheDocument();
  });

  it('archivada solo se lee hasta volver a usarla; la que no existe lo dice', async () => {
    renderizarApp(RUTA, conCompanias([{ ...VIAJES, archivada: true }]));
    await userEvent.click(await screen.findByRole('button', { name: 'Volver a usarla' }));
    expect(await abrir()).toHaveValue('Viajes del Putumayo S.A.S.');
    expect(screen.getByText('Ya puedes volver a usarla')).toBeInTheDocument();
    cleanup();
    renderizarApp(RUTA, {
      ...conCompanias([]),
      [`GET ${UNA}`]: () => error(404, 'compania.no_encontrada'),
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No encontramos esa empresa' }),
    ).toBeInTheDocument();
  });
});

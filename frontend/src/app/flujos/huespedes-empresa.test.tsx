import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, type Manejadores, renderizarApp } from './app-falsa';
import {
  ABIERTA,
  ANDINOS,
  ASOCIAR,
  AUTORIZACION,
  AUTORIZAR,
  conHuespedes,
  FICHA,
  LUZ,
  luz,
  luzBloqueada,
  OPCIONES,
  VIAJES,
} from './datos-huespedes';

/** Por cuál empresa viene un huésped, desde su ficha (#92). */
const RUTA = `/huespedes/${LUZ}`;
const conEmpresa = (archivada = false) => ({ ...luz, compania: { ...ANDINOS, archivada } });
const anterior = { ...luz, autorizacion: { ...luz.autorizacion, cubreCompania: false } };

/** Una API que recuerda la ficha: asociar y autorizar cambian lo que se ve después. */
function ficha(inicial: typeof luz, otros: Manejadores = {}, ...permisos: string[]): Manejadores {
  let actual = inicial;
  return {
    ...conHuespedes('companias.ver', ...permisos),
    [FICHA]: () => exito(actual),
    [OPCIONES]: () => exito({ companias: [ANDINOS, VIAJES], hayMas: false }),
    [ASOCIAR]: (cuerpo) => {
      const { companiaId } = cuerpo as { companiaId: string | null };
      const c = [ANDINOS, VIAJES].find((x) => x.companiaId === companiaId);
      actual = {
        ...actual,
        version: actual.version + 1,
        compania: c ? { ...c, archivada: false } : null,
      };
      return exito(actual);
    },
    [AUTORIZAR]: () => {
      actual = { ...actual, autorizacion: { ...luz.autorizacion, numero: 2 } };
      return exito(actual);
    },
    ...otros,
  };
}
const tocar = async (nombre: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name: nombre }));
const elegirAndinos = async () => {
  await tocar('Asociar empresa');
  await tocar('Elegir Transportes Andinos');
};
const autorizar = async () => {
  await userEvent.click(await screen.findByRole('radio', { name: 'En persona' }));
  await userEvent.click(screen.getByRole('checkbox'));
  await tocar('Guardar y asociar');
};

describe('La empresa del huésped', () => {
  it('se asocia en dos toques y el foco vuelve a la tarjeta', async () => {
    const { de } = renderizarApp(RUTA, ficha(luz));
    await elegirAndinos();
    expect(await screen.findByText('Asociamos la empresa')).toBeInTheDocument();
    expect(screen.getByText('Transportes Andinos')).toBeInTheDocument();
    expect(screen.getByText('NIT 900.373.913-4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Empresa' })).toHaveFocus();
    expect(de(ASOCIAR)[0]?.cuerpo).toEqual({ version: 1, companiaId: ANDINOS.companiaId });
    expect(de(AUTORIZAR)).toHaveLength(0);
  });

  it('se cambia por otra, se quita y se puede deshacer', async () => {
    const { de } = renderizarApp(RUTA, ficha(conEmpresa()));
    await tocar('Cambiar Transportes Andinos por otra empresa');
    expect(await screen.findByText('Es la que tiene')).toBeInTheDocument();
    await tocar('Elegir Viajes del Putumayo');
    await tocar('Quitar Viajes del Putumayo');
    expect(await screen.findByText('Quitamos la empresa')).toBeInTheDocument();
    // Un toque enseguida podría ser un doble toque.
    await new Promise((r) => setTimeout(r, 450));
    await tocar('Deshacer');
    expect(await screen.findByText('Viajes del Putumayo')).toBeInTheDocument();
    expect(de(ASOCIAR).map((l) => (l.cuerpo as { companiaId: string }).companiaId)).toEqual([
      VIAJES.companiaId,
      null,
      VIAJES.companiaId,
    ]);
  });

  it('a quien aceptó el texto anterior se le lee el nuevo, sin volver a elegir', async () => {
    const { de } = renderizarApp(RUTA, ficha(anterior));
    await elegirAndinos();
    expect(await screen.findByText(/^Falta su permiso/)).toBeInTheDocument();
    expect(de(ASOCIAR)).toHaveLength(0);
    await autorizar();
    expect(await screen.findByText('Asociamos la empresa')).toBeInTheDocument();
    expect(de(AUTORIZAR)[0]?.cuerpo).toMatchObject({ previa: 1, versionTexto: '2026-12-24' });
    expect(de(ASOCIAR)).toHaveLength(1);
  });

  it('si autoriza y falla la red al asociar, reintentar no le pide permiso otra vez', async () => {
    let caida = true;
    const base = ficha(anterior);
    const { de } = renderizarApp(RUTA, {
      ...base,
      [ASOCIAR]: (...a) =>
        caida ? fallo({ tipo: 'red' }) : (base[ASOCIAR]?.(...a) ?? fallo({ tipo: 'red' })),
    });
    await elegirAndinos();
    await autorizar();
    expect(await screen.findByText(/^Guardamos su autorización, pero falta/)).toBeInTheDocument();
    caida = false;
    await tocar('Reintentar');
    expect(await screen.findByText('Asociamos la empresa')).toBeInTheDocument();
    expect(de(AUTORIZAR)).toHaveLength(1);
  });

  it('si no acepta el texto nuevo, no cambia nada', async () => {
    const { de } = renderizarApp(RUTA, ficha(anterior));
    await elegirAndinos();
    await tocar('Seguir sin empresa');
    expect(await screen.findByRole('button', { name: 'Asociar empresa' })).toBeInTheDocument();
    expect([...de(ASOCIAR), ...de(AUTORIZAR)]).toHaveLength(0);
  });

  it('si la archivaron al elegirla, pide otra; si otro cambió la ficha, muestra cómo quedó', async () => {
    const respuestas = [
      () => error(409, 'huesped.compania_archivada'),
      () => error(409, 'huesped.version_vieja'),
    ];
    renderizarApp(RUTA, ficha(luz, { [ASOCIAR]: () => respuestas.shift()?.() ?? error(500) }));
    await elegirAndinos();
    expect(await screen.findByText('Esa empresa se acaba de archivar')).toBeInTheDocument();
    // El aviso tiene el foco, no la lista que volvió a salir debajo.
    expect(document.activeElement).toHaveTextContent(/^Esa empresa se acaba de archivar/);
    await tocar('Elegir Viajes del Putumayo');
    expect(await screen.findByText('Alguien más cambió esta ficha')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Asociar empresa' })).toBeInTheDocument();
  });

  it('si la retiró mientras tanto, la ficha se bloquea y lo dice', async () => {
    let retirada = false;
    renderizarApp(RUTA, {
      ...ficha(luz),
      [FICHA]: () => exito(retirada ? luzBloqueada : luz),
      [ASOCIAR]: () => {
        retirada = true;
        return error(409, 'huesped.sin_autorizacion');
      },
    });
    await elegirAndinos();
    const aviso = await screen.findByText('Retiró su autorización');
    await waitFor(() => {
      expect(document.activeElement).toContainElement(aviso);
    });
    expect(screen.queryByRole('heading', { name: 'Empresa' })).not.toBeInTheDocument();
  });

  it('una archivada se conserva, y al quitarla no ofrece deshacer', async () => {
    renderizarApp(RUTA, ficha(conEmpresa(true)));
    expect(await screen.findByText('Archivada')).toBeInTheDocument();
    await tocar('Quitar Transportes Andinos');
    expect(await screen.findByText('Quitamos la empresa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
  });

  it('sin empresas, quien las maneja puede registrarla y recepción sabe a quién pedirla', async () => {
    const vacio = { [OPCIONES]: () => exito({ companias: [], hayMas: false }) };
    renderizarApp(RUTA, ficha(luz, vacio, 'companias.gestionar'));
    await tocar('Asociar empresa');
    expect(await screen.findByRole('link', { name: 'Registrar empresa' })).toBeInTheDocument();
    cleanup();
    renderizarApp(RUTA, ficha(luz, vacio));
    await tocar('Asociar empresa');
    expect(await screen.findByText(/^Pídele al dueño o al administrador/)).toBeInTheDocument();
    cleanup();
    // Hay otras, pero no la suya.
    renderizarApp(RUTA, ficha(luz, {}, 'companias.gestionar'));
    await tocar('Asociar empresa');
    expect(await screen.findByText(/^¿No está\?/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registrar empresa' })).toBeInTheDocument();
  });

  it('con muchas se busca por el nombre o el NIT', async () => {
    const { de } = renderizarApp(
      RUTA,
      ficha(luz, {
        [OPCIONES]: (cuerpo) =>
          (cuerpo as { texto: string }).texto === ''
            ? exito({ companias: [ANDINOS], hayMas: true })
            : exito({ companias: [], hayMas: false }),
      }),
    );
    await tocar('Asociar empresa');
    await userEvent.type(await screen.findByLabelText('Buscar por nombre o NIT'), 'zeta');
    expect(await screen.findByText(/^Ninguna empresa coincide/)).toBeInTheDocument();
    expect(screen.getByText(/^¿No está\? Pídele al dueño/)).toBeInTheDocument();
    expect(de(OPCIONES).at(-1)?.cuerpo).toEqual({ texto: 'zeta' });
  });

  it('con el registro cerrado y el texto anterior, avisa antes de elegir', async () => {
    renderizarApp(
      RUTA,
      ficha(anterior, { [AUTORIZACION]: () => exito({ ...ABIERTA, abierta: false }) }),
    );
    await tocar('Asociar empresa');
    expect(await screen.findByText('Aún no puedes asociar su empresa')).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^Aún no puedes asociar/);
    expect(screen.queryByRole('button', { name: /^Elegir/ })).not.toBeInTheDocument();
    await tocar('Cancelar');
    expect(await screen.findByRole('button', { name: 'Asociar empresa' })).toBeInTheDocument();
  });
});

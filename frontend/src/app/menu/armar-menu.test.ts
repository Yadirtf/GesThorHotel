import { describe, expect, it } from 'vitest';

import type { EntradaMenu } from '@/compartido/composicion';
import { ROLES_SEDE, type Permiso, type RolEfectivo } from '@/compartido/dominio/roles';
import type { SedeAcceso } from '@/funcionalidades/acceso';

import { crearEnrutador } from '../enrutador/enrutador';
import { validarMenu } from '../composicion/validar-menu';
import { armarMenu, atajosDe, soloSuLista } from './armar-menu';
import { entradasRegistradas } from './entradas-registradas';

const RECEPCION: readonly Permiso[] = [
  'estados.gestionar',
  'estados.limpiar',
  'reservas.gestionar',
  'huespedes.gestionar',
];
const ADMINISTRADOR: readonly Permiso[] = [
  'equipo.ver',
  'equipo.gestionar',
  'habitaciones.gestionar',
  'tarifas.gestionar',
  'politicas.gestionar',
  'companias.gestionar',
  'estados.inspeccionar',
  'limpieza.asignar',
  ...(['cartera.ver', 'cartera.cobrar', 'informes.ver'] as const),
  ...RECEPCION,
];
/** Los mismos permisos que da la API a cada rol (backend/src/compartido/dominio/permisos.ts). */
const PERMISOS_DE: Readonly<Record<RolEfectivo, readonly Permiso[]>> = {
  dueno: [
    ...ADMINISTRADOR,
    'sedes.gestionar',
    'huespedes.configurar',
    'auditoria.ver',
    'suscripcion.ver',
    'suscripcion.pagar',
  ],
  administrador: ADMINISTRADOR,
  recepcion: RECEPCION,
  'ama-de-llaves': [
    'estados.gestionar',
    'estados.limpiar',
    'estados.inspeccionar',
    'limpieza.asignar',
    'limpieza.propias',
  ],
  camarera: ['limpieza.propias'],
  mantenimiento: ['estados.gestionar'],
  contador: ['cartera.ver', 'informes.ver'],
};

const sede = (rol: RolEfectivo, modulos: SedeAcceso['modulos'] = []): SedeAcceso => ({
  sedeId: 's',
  nombre: 'Centro',
  rol,
  permisos: PERMISOS_DE[rol],
  modulos,
});
const textos = (menu: readonly { readonly texto: string }[]) => menu.map((e) => e.texto);

/** Dos módulos opcionales como los que vendrán: hoy todas las pantallas son del núcleo. */
const LAVANDERIA: EntradaMenu = {
  ruta: '/lavanderia',
  texto: 'Lavandería',
  icono: 'cama',
  grupo: 'principal',
  orden: 20,
  permiso: 'huespedes.gestionar',
  modulo: 'lavanderia',
  atajo: { ruta: '/lavanderia/nueva', texto: 'Recibir ropa' },
};
const SERVICIOS: EntradaMenu = {
  ...LAVANDERIA,
  ruta: '/servicios',
  texto: 'Servicios',
  orden: 15,
  permiso: 'equipo.gestionar',
  modulo: 'servicios',
  atajo: { ruta: '/servicios/nuevo', texto: 'Agregar servicio' },
};
const TODAS = [LAVANDERIA, ...entradasRegistradas, SERVICIOS];

const DEL_DIA = [
  'Llegadas',
  'Calendario',
  'Reservas',
  'Cierre del día',
  'Huéspedes',
  'Limpieza',
] as const;

describe('menú según el rol', () => {
  it.each([
    [
      'dueno',
      [
        ...DEL_DIA,
        'Habitaciones',
        'Tarifas',
        'Políticas',
        'Equipo',
        'Empresas',
        'Informes',
        'Sedes',
        'Actividad',
        'Mi plan',
      ],
    ],
    [
      'administrador',
      [...DEL_DIA, 'Habitaciones', 'Tarifas', 'Políticas', 'Equipo', 'Empresas', 'Informes'],
    ],
    ['recepcion', [...DEL_DIA, 'Políticas']],
    ['ama-de-llaves', ['Limpieza']],
    ['camarera', ['Limpieza']],
    ['mantenimiento', ['Limpieza']],
    ['contador', ['Empresas', 'Informes']],
  ] as const)('%s', (rol, esperado) => {
    expect(textos(armarMenu(entradasRegistradas, sede(rol)))).toEqual(esperado);
  });

  it('a Inicio van como mucho cinco tareas', () => {
    expect(textos(atajosDe(armarMenu(entradasRegistradas, sede('dueno'))))).toEqual([
      'Ver quién llega y quién sale',
      'Crear una reserva',
      'Recibir sin reserva',
      'Buscar o registrar huésped',
      'Ver cómo van las habitaciones',
    ]);
    const suyos = atajosDe(armarMenu(entradasRegistradas, sede('contador')));
    expect(textos(suyos)).toEqual(['Ver qué empresas te deben', 'Ver cómo va el mes']);
    const activos = [
      { codigo: 'servicios', estado: 'activo' },
      { codigo: 'lavanderia', estado: 'activo' },
    ] as const;
    expect(atajosDe(armarMenu(TODAS, sede('dueno', activos)))).toHaveLength(5);
  });
});

describe('menú según los módulos', () => {
  const opcionales = (rol: RolEfectivo, modulos: SedeAcceso['modulos']) =>
    armarMenu(TODAS, sede(rol, modulos))
      .filter((e) => e.modulo)
      .map((e) => [e.texto, e.soloLectura]);

  it.each([
    ['ninguno contratado', [], []],
    ['uno activo', [{ codigo: 'servicios', estado: 'activo' }], [['Servicios', false]]],
    [
      'uno activo y otro apagado: cada uno en su lugar',
      [
        { codigo: 'lavanderia', estado: 'solo-lectura' },
        { codigo: 'servicios', estado: 'activo' },
      ],
      [
        ['Servicios', false],
        ['Lavandería', true],
      ],
    ],
    ['uno que esta versión no conoce', [{ codigo: 'spa', estado: 'activo' }], []],
  ] as const)('%s', (_caso, modulos, esperado) => {
    expect(opcionales('dueno', modulos)).toEqual(esperado);
  });

  it('el módulo encendido no basta: hace falta el permiso', () => {
    const activos = ROLES_SEDE.map((rol) =>
      opcionales(rol, [{ codigo: 'servicios', estado: 'activo' }]),
    );
    expect(activos).toEqual([[['Servicios', false]], [], [], [], [], []]);
  });

  it('un módulo en solo lectura sigue en el menú, pero no ofrece su tarea', () => {
    const menu = armarMenu(
      [LAVANDERIA],
      sede('recepcion', [{ codigo: 'lavanderia', estado: 'solo-lectura' }]),
    );
    expect(menu).toHaveLength(1);
    expect(atajosDe(menu)).toEqual([]);
  });
});

describe('quien solo ve su lista (#116)', () => {
  it.each(Object.keys(PERMISOS_DE) as RolEfectivo[])('%s', (rol) => {
    const menu = armarMenu(entradasRegistradas, sede(rol));
    expect(soloSuLista(menu)).toBe(rol === 'camarera');
  });
});

describe('entradas declaradas', () => {
  it('todas las rutas y los atajos existen en la app', () => {
    const rutas = Object.keys(crearEnrutador().routesByPath);
    for (const { ruta, atajo, otroAtajo } of entradasRegistradas)
      for (const una of [ruta, atajo?.ruta, otroAtajo?.ruta]) if (una) expect(rutas).toContain(una);
  });

  it('no admite dos en la misma ruta ni en el mismo lugar', () => {
    expect(() => validarMenu([LAVANDERIA, { ...LAVANDERIA, orden: 99 }])).toThrow(/la ruta/);
    expect(() => validarMenu([LAVANDERIA, { ...LAVANDERIA, ruta: '/otra' }])).toThrow(
      /el lugar 20/,
    );
    expect(validarMenu([LAVANDERIA, SERVICIOS])).toHaveLength(2);
  });
});

describe('Con la sesión abierta con PIN (#66)', () => {
  const pideContrasena = (conPin: boolean) =>
    armarMenu(entradasRegistradas, sede('recepcion'), conPin)
      .filter((e) => e.pideContrasena)
      .map((e) => e.texto);

  it('marca lo que pedirá la contraseña y deja libre lo que recepción consulta a cada rato', () => {
    expect(pideContrasena(true)).toContain('Huéspedes');
    expect(pideContrasena(true)).not.toContain('Políticas');
    expect(pideContrasena(false)).toEqual([]);
  });
});

// Datos de ejemplo de los flujos del equipo (solo pruebas).
export const SEDE_A = '11111111-1111-4111-8111-111111111111';
export const SEDE_B = '22222222-2222-4222-8222-222222222222';
export const ANA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const LUIS = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const MARTA = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const INVITACION = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
export const TOKEN = 'A'.repeat(43);

const GESTION = ['equipo.ver', 'equipo.gestionar'];

export const accesoDueno = {
  miembroId: ANA,
  esDueno: true,
  sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'dueno', permisos: GESTION }],
};

export const accesoAdminDosSedes = {
  miembroId: ANA,
  esDueno: false,
  sedes: [
    { sedeId: SEDE_A, nombre: 'Centro', rol: 'administrador', permisos: GESTION },
    { sedeId: SEDE_B, nombre: 'Playa', rol: 'recepcion', permisos: [] },
  ],
};

export const accesoRecepcion = {
  miembroId: LUIS,
  esDueno: false,
  sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'recepcion', permisos: [] }],
};

export const equipo = {
  miembros: [
    {
      miembroId: MARTA,
      nombre: 'Marta Ruiz',
      correo: 'marta.centro',
      esDueno: false,
      estado: 'inactivo',
      roles: [],
    },
    {
      miembroId: LUIS,
      nombre: 'Luis Pérez',
      correo: 'luis.centro',
      esDueno: false,
      estado: 'activo',
      roles: [{ sedeId: SEDE_A, rol: 'recepcion' }],
    },
    {
      miembroId: ANA,
      nombre: 'Ana Gómez',
      correo: 'ana@hotel.co',
      esDueno: true,
      estado: 'activo',
      roles: [],
    },
  ],
};

export const pendientes = {
  invitaciones: [
    {
      invitacionId: INVITACION,
      nombre: 'Rosa Díaz',
      usuario: 'rosa.centro',
      roles: [{ sedeId: SEDE_A, rol: 'ama-de-llaves' }],
      venceEn: '2026-12-19T15:00:00.000Z',
      vencida: false,
    },
  ],
};

export const enlace = {
  invitacionId: INVITACION,
  usuario: 'rosa.centro',
  token: TOKEN,
  venceEn: '2026-12-19T15:00:00.000Z',
};

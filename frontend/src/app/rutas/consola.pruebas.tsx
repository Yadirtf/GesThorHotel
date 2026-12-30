import { createFileRoute, redirect } from '@tanstack/react-router';

/** Las pruebas y los regalos se dan ahora desde la ficha del cliente (#112): quien guardó esta dirección llega igual. */
export const Route = createFileRoute('/consola/pruebas')({
  beforeLoad: () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- así redirige TanStack Router
    throw redirect({ to: '/consola/clientes', replace: true });
  },
});

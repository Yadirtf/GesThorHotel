import { createFileRoute, redirect } from '@tanstack/react-router';

/** «/consola» a secas abre los clientes. */
export const Route = createFileRoute('/consola/')({
  beforeLoad: () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- así redirige TanStack Router
    throw redirect({ to: '/consola/clientes', replace: true });
  },
});

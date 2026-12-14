export function SignOutButton() {
  return (
    <form action="/auth/signout" method="post">
      <button type="submit" className="min-h-11 px-2 text-sm font-medium underline">
        Cerrar sesión
      </button>
    </form>
  );
}

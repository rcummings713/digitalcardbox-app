// Roles come from the server's verified session. Protected operations also
// require current MFA. Legacy site operator privileges remain independent.
export function hasAdminAccess(session) {
  return session?.adminRole === "owner" || session?.adminRole === "dev-admin";
}

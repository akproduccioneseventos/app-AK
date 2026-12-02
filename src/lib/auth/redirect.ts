export function sanitizeAppRedirect(value: string | null | undefined): string {
  if (!value) return '/mi-dia';
  if (!value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

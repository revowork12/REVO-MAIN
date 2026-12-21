/**
 * Dev authentication credentials.
 * Delete this file + restart to revert to real Supabase auth.
 */
export const DEV_CREDENTIALS = {
  email: 'admin@restaurant.com',
  password: 'admin123',
  role: 'owner',
}

export const DEV_SESSION = {
  user: { id: 'dev-user', email: 'admin@restaurant.com' },
  session: { access_token: 'dev-token', refresh_token: 'dev-refresh' },
}

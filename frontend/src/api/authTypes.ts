import type { AuthSession, AuthUser } from './types'

export interface AuthCredentials {
  username: string
  password: string
}

export interface AuthService {
  register(credentials: AuthCredentials): Promise<AuthUser>
  login(credentials: AuthCredentials): Promise<AuthSession>
  logout(accessToken?: string | null): Promise<void>
}

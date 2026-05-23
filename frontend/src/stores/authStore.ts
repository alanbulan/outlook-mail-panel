import { create } from 'zustand'

const TOKEN_KEY = 'outlook_mail_panel_token'

type AuthState = {
  token: string | null
  setToken: (token: string | null) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem(TOKEN_KEY),
  setToken: (token) => {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
    set({ token })
  },
}))

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY)
}

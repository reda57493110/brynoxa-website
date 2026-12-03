import api, { resetSessionCheck } from './client'
import type { BusinessApplication } from './wholesaleApi'
import type { Address, ApiResponse, AuthPayload, User } from '@/types'

export const authApi = {
  register: (payload: { name: string; email: string; password: string; phone?: string; business?: BusinessApplication }) =>
    api.post<ApiResponse<AuthPayload>>('/auth/register', payload),

  /** "Continue with Google": the token Google's button gives */
  google: (credential: string) => api.post<ApiResponse<AuthPayload>>('/auth/google', { credential }),
  login: (payload: { email: string; password: string }) =>
    api.post<ApiResponse<AuthPayload>>('/auth/login', payload),

  requestPasswordReset: (email: string) =>
    api.post<ApiResponse<null>>('/auth/password-reset/request', { email }),

  /** Forgot password: the 6-digit code from the email → a one-time key for the new-password step */
  verifyResetCode: (email: string, code: string) =>
    api.post<ApiResponse<{ token: string }>>('/auth/password-reset/verify-code', { email, code }),

  verifyEmail: (token: string) =>
    api.post<ApiResponse<null>>('/auth/verification/confirm', { token }),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    api.post<ApiResponse<null>>('/auth/password-reset/confirm', payload),

  completeMfaLogin: (payload: { mfaToken: string; code: string }) =>
    api.post<ApiResponse<AuthPayload>>('/auth/mfa/login', payload),

  /** rotate: true = a brand-new QR code ("New QR code"); otherwise the pending one is shown again */
  setupMfa: (rotate = false) =>
    api.post<ApiResponse<{ secret: string; qrCodeDataUrl: string }>>('/auth/mfa/setup', { rotate }),

  /** secret: the key shown on screen, so the server can explain a mismatch */
  verifyMfaSetup: (code: string, secret?: string) =>
    api.post<ApiResponse<{ recoveryCodes: string[] }>>('/auth/mfa/verify', { code, secret }),

  disableMfa: (code: string) =>
    api.post<ApiResponse<null>>('/auth/mfa/disable', { code }),

  logout: async () => {
    try {
      return await api.post<ApiResponse<null>>('/auth/logout')
    } finally {
      resetSessionCheck()
    }
  },

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    api.post<ApiResponse<null>>('/auth/change-password', payload),

  me: () => api.get<ApiResponse<User>>('/auth/me'),

  updateProfile: (payload: { name?: string; phone?: string }) =>
    api.patch<ApiResponse<User>>('/auth/me', payload),

  addAddress: (payload: Omit<Address, '_id'>) =>
    api.post<ApiResponse<User>>('/auth/me/addresses', payload),

  deleteAddress: (id: string) =>
    api.delete<ApiResponse<User>>(`/auth/me/addresses/${id}`),
}

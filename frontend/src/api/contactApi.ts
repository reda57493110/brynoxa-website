import api from './client'
import type { ApiResponse } from '@/types'

export const contactApi = {
  sendMessage: (payload: {
    name: string
    email: string
    subject: string
    message: string
    orderNumber?: string
    phone?: string
    business?: { company: string; ice?: string; quantity?: string; city?: string; invoice?: boolean }
  }) => api.post<ApiResponse<{ id: string }>>('/contact', payload),

  subscribe: (email: string) =>
    api.post<ApiResponse<{ email: string }>>('/newsletter', { email }),

  /** The signed link at the bottom of a newsletter email */
  unsubscribe: (id: string, t: string) =>
    api.post<ApiResponse<{ unsubscribed: boolean }>>('/newsletter/unsubscribe', { id, t }),
}

import api from './client'
import type { ApiResponse } from '@/types'

export type PhotoStore = 'cloudinary' | 'database' | 'outside'

/** One photo of the shop (Admin → Catalog → Photos) */
export interface PhotoRow {
  kind: 'product' | 'category' | 'brand'
  ownerId: string
  ownerName: string
  url: string
  primary: boolean
  store: PhotoStore
  /** Real weight of the original file; null when unknown (outside links) */
  bytes: number | null
  width: number | null
  height: number | null
  format: string | null
}

export interface PhotoLibrary {
  cloudinary: { connected: boolean; listed: boolean }
  summary: {
    all: { count: number; bytes: number }
    cloudinary: { count: number; bytes: number }
    database: { count: number; bytes: number }
    outside: { count: number }
    big: number
    unused: { count: number; bytes: number }
  }
  items: PhotoRow[]
}

export const photosApi = {
  library: () => api.get<ApiResponse<PhotoLibrary>>('/admin/photos'),
}

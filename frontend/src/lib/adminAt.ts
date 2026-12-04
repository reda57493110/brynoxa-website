import type { AdminKey } from '../i18n/admin'

/**
 * at() for files the shop also loads (lib/orderStatus): the admin texts register themselves here when the
 * admin opens (i18n/admin), so shop pages (Orders, Track order) never download every admin text.
 */
type At = (key: AdminKey, vars?: Record<string, string | number>) => string
let impl: At = (key) => key
export function registerAdminAt(fn: At) {
  impl = fn
}
export function at(key: AdminKey, vars?: Record<string, string | number>) {
  return impl(key, vars)
}

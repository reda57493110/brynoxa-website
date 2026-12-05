/** Staff roles shown in Admin → Roles (pages/admin/Roles.tsx): assignable roles, password minimum and what each role can open. */
import { hasPermission, type Permission, type StaffRole } from '@/lib/permissions'
import { at, type AdminKey } from '@/i18n/admin'

/** Hireable roles only — Owner is fixed and never assignable from this page. */
export type AssignableRole = Exclude<StaffRole, 'admin'>
export const ASSIGNABLE_ROLES: AssignableRole[] = ['orders', 'catalog', 'support', 'marketing']

// Same minimum as the server for staff accounts
export const STAFF_PASSWORD_MIN = 12

/** Role name in the admin language (role.* keys of i18n/admin.ts). */
export const roleText = (role: string) => at(`role.${role}` as AdminKey)

export const ROLE_OPTIONS = ASSIGNABLE_ROLES.map((value) => ({
  value,
  get label() { return roleText(value) },
}))

/**
 * Admin areas and the permissions behind them. What a role can do is read from ROLE_PERMISSIONS
 * (lib/permissions.ts, mirrored on the server), so this list never drifts from the real rules.
 */
const AREAS: { label: string; view: Permission; edit?: Permission; extra?: { perm: Permission; text: string } }[] = [
  { get label() { return at('ppl.area.orders') }, view: 'orders:read', edit: 'orders:write' },
  { get label() { return at('ppl.area.customers') }, view: 'customers:read', edit: 'customers:write' },
  { get label() { return at('ppl.area.products') }, view: 'products:read', edit: 'products:write', extra: { perm: 'products:delete', get text() { return at('ppl.area.delete') } } },
  { get label() { return at('ppl.area.inventory') }, view: 'inventory:write', edit: 'inventory:write', extra: { perm: 'inventory:approve', get text() { return at('ppl.area.approvals') } } },
  { get label() { return at('ppl.area.inbox') }, view: 'messages', edit: 'messages' },
  { get label() { return at('ppl.area.coupons') }, view: 'coupons', edit: 'coupons' },
  { get label() { return at('ppl.area.push') }, view: 'push', edit: 'push' },
]

export function roleAccess(role: AssignableRole) {
  return AREAS.filter((a) => hasPermission(role, a.view)).map((a) => ({
    label: a.label,
    viewOnly: !a.edit || !hasPermission(role, a.edit),
    extra: a.extra && hasPermission(role, a.extra.perm) ? a.extra.text : undefined,
  }))
}

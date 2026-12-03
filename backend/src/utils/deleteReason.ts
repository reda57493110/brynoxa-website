import { ApiError } from './ApiError';

/**
 * Deleting an order, a customer or a product needs a short reason from the person doing it. It is
 * kept with the line in Team history (StaffAction.reason), with what was deleted (`detail`).
 */
export function deleteReason(input: unknown) {
  const reason = typeof input === 'string' ? input.trim().replace(/\s+/g, ' ') : '';
  if (reason.length < 3) throw new ApiError(400, 'Write why you delete it (a few words)');
  return reason.slice(0, 500);
}

/** What the request handler tells the staff log about a delete (read by trackStaffRequest) */
export type StaffNote = { reason?: string; detail?: string };

export function noteStaffAction(req: unknown, note: StaffNote) {
  (req as { __staffNote?: StaffNote }).__staffNote = note;
}

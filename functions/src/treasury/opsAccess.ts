/**
 * Who is ops. One account: the release / ops desk is for this uid only, enforced
 * server-side by every `ops_*` callable. Anyone else (including the former CoreAgent
 * ops account) is refused.
 */
export const OPS_UID = 'jL7u8ZYZJweR05AYJutSSL7m3fp1'

export function isOpsUid(uid: string | undefined | null): boolean {
  return Boolean(uid) && uid === OPS_UID
}

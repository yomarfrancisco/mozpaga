import { AGENT_UID } from '@/types/transactions'

const OPS_UID = 'jL7u8ZYZJweR05AYJutSSL7m3fp1'

export function isPaymentCatalogAdmin(uid: string | undefined | null): boolean {
  return Boolean(uid) && (uid === AGENT_UID || uid === OPS_UID)
}

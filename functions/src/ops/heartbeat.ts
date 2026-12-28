import * as admin from 'firebase-admin'

export async function writeOpsHeartbeat(
  id: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  try {
    await admin.firestore().collection('opsHeartbeats').doc(id).set(
      {
        id,
        atMs: Date.now(),
        ...extra,
      },
      { merge: true },
    )
  } catch (error) {
    console.warn('[opsHeartbeat] write failed', id, error instanceof Error ? error.message : 'unknown')
  }
}

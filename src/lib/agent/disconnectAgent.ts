'use client'

import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { revokeDeskAgent } from '@/lib/desk/routingAgentClient'
import { revokeAgent } from '@/lib/vault/earnAgentClient'

/** Revoke the paired agent (desk + vault) and reset every client store to "not connected". */
export async function disconnectAgent(): Promise<void> {
  await Promise.all([revokeDeskAgent().catch(() => null), revokeAgent().catch(() => null)])
  useRoutingAiStore.getState().disconnect()
  const earn = useEarnAgentStore.getState()
  earn.setAgent({
    ...earn.agent,
    status: 'none',
    name: null,
    keySuffix: null,
    agentWallet: null,
    agentWalletRegisteredAtMs: null,
  })
  earn.setWaiting(null)
}

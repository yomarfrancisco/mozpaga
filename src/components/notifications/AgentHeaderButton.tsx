'use client'

import Image from 'next/image'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import {
  isAgentConnected,
  isAgentWaiting,
} from '@/lib/agent/agentConnection'
import listStyles from '@/components/Inbox/FinancialInboxListSheet.module.css'
import styles from './AgentHeaderButton.module.css'

/**
 * Quiet header control — left of close. Spark when idle, Cursor logo when paired.
 */
export function AgentHeaderButton() {
  const deskAiState = useRoutingAiStore((s) => s.aiState)
  const aiSheet = useRoutingAiStore((s) => s.aiSheet)
  const setAiSheet = useRoutingAiStore((s) => s.setAiSheet)
  const earnAgent = useEarnAgentStore((s) => s.agent)
  const waitingPrompt = useEarnAgentStore((s) => s.waitingPrompt)

  const connected = isAgentConnected({ deskAiState, earnAgent })
  const waiting = isAgentWaiting({ deskAiState, earnAgent, waitingPrompt })

  const onClick = () => {
    if (connected) {
      setAiSheet(aiSheet === 'agent' || aiSheet === 'limits' ? 'none' : 'agent')
      return
    }
    if (waiting || aiSheet === 'waiting') {
      setAiSheet(aiSheet === 'waiting' ? 'none' : 'waiting')
      return
    }
    setAiSheet(aiSheet === 'offer' ? 'none' : 'offer')
  }

  return (
    <button
      type="button"
      className={`${listStyles.deskAskClose} ${styles.aiBtn}${
        connected ? ` ${styles.aiBtnConnected}` : ''
      }`}
      aria-label={connected ? 'Your agent' : 'Connect your AI'}
      aria-pressed={connected}
      onClick={onClick}
    >
      {connected ? (
        <>
          <span className={styles.iconWrap}>
            <Image
              src="/assets/agents/cursor.png"
              alt=""
              width={46}
              height={46}
              className={styles.cursorLogo}
              unoptimized
            />
          </span>
          <span className={styles.connectedDot} aria-hidden />
        </>
      ) : (
        <Image
          src="/assets/agents/ai-spark.svg"
          alt=""
          width={22}
          height={22}
          className={styles.spark}
          unoptimized
        />
      )}
    </button>
  )
}

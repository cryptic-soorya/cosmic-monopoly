'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { usePartykit } from '@/hooks/usePartykit'
import { useGameStore } from '@/store/gameStore'
import { StarField } from '@/components/ui/StarField'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { Arena } from './Arena'
import { JoinForm } from './JoinForm'
import { LobbyScreen } from './LobbyScreen'
import { ErrorToast } from './ErrorToast'

// Which screen to show is derived purely from synced server state: not connected yet, no seat,
// lobby, or the running game. No game logic lives here.
export function OnlineGame({ roomId }: { roomId: string }) {
  const router = useRouter()
  const { isConnected, join, leave, configure, addBot, removePlayer, startGame, sendAction } = usePartykit(roomId)
  const state = useGameStore(s => s.state)
  const selfId = useGameStore(s => s.selfId)
  const hasSynced = useGameStore(s => s.hasSynced)
  const reset = useGameStore(s => s.reset)

  // Don't leak one room's state into the next page
  useEffect(() => reset, [reset])

  const seated = !!state && !!selfId && state.players.some(p => p.id === selfId)

  let body: React.ReactNode
  if (!hasSynced || !selfId) {
    body = <Splash text={isConnected ? 'Syncing with the room…' : 'Connecting to the cosmos…'} />
  } else if (state && seated && state.phase === 'lobby') {
    body = (
      <LobbyScreen
        state={state}
        selfId={selfId}
        isConnected={isConnected}
        onConfigure={configure}
        onAddBot={addBot}
        onRemove={removePlayer}
        onStart={startGame}
        onLeave={() => {
          leave()
          router.push('/lobby')
        }}
      />
    )
  } else if (state && seated) {
    return (
      <>
        <StarField />
        <Arena state={state} online={{ viewerId: selfId, roomId, isConnected, send: sendAction }} />
        <ErrorToast />
      </>
    )
  } else if (state && state.phase !== 'lobby') {
    body = <Splash text="This game has already started." action={() => router.push('/lobby')} actionLabel="Back to lobby" />
  } else {
    body = <JoinForm roomId={roomId} onJoin={join} />
  }

  return (
    <>
      <StarField />
      <main className="grid min-h-screen place-items-center p-4">{body}</main>
      <ErrorToast />
    </>
  )
}

function Splash({ text, action, actionLabel }: { text: string; action?: () => void; actionLabel?: string }) {
  return (
    <div className="text-center" role="status">
      <div className="mx-auto mb-4 size-4 animate-pulse rounded-full bg-cosmic-nebula shadow-[var(--glow-nebula)]" />
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-slate-400">{text}</p>
      {action && (
        <CosmicButton variant="ghost" className="mt-4" onClick={action}>{actionLabel}</CosmicButton>
      )}
    </div>
  )
}

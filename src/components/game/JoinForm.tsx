'use client'

import { useState } from 'react'
import { TOKENS, MAX_NAME_LENGTH } from '@/game/lobby'
import type { TokenType } from '@/game/types'
import { CosmicButton } from '@/components/ui/CosmicButton'
import { Chip } from '@/components/ui/Chip'

const NAME_KEY = 'cosmic-player-name'

// Remembering the name is a convenience only; storage can throw or be empty in private windows
function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

interface JoinFormProps {
  roomId: string
  onJoin: (name: string, token: TokenType) => void
}

export function JoinForm({ roomId, onJoin }: JoinFormProps) {
  const [name, setName] = useState(savedName)
  const [token, setToken] = useState<TokenType>('ship')
  const trimmed = name.trim()

  return (
    <form
      className="w-full max-w-md rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-deep/80 p-8 shadow-[var(--glow-nebula)] backdrop-blur-md"
      onSubmit={e => {
        e.preventDefault()
        if (!trimmed) return
        try {
          localStorage.setItem(NAME_KEY, trimmed)
        } catch {
          // not persisted; fine
        }
        onJoin(trimmed, token)
      }}
    >
      <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">Room {roomId}</p>
      <h1 className="mt-2 font-display text-2xl font-black uppercase tracking-[0.2em] text-white">Take your seat</h1>

      <label className="mt-6 block font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">
        Pilot name
        <input
          autoFocus
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={e => setName(e.target.value)}
          className="mt-2 w-full rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void px-3 py-2 font-body text-sm normal-case tracking-normal text-white outline-none focus:border-[var(--cosmic-border-bright)]"
        />
      </label>

      <p className="mb-2 mt-5 font-mono text-[10px] uppercase tracking-[0.3em] text-slate-500">Token</p>
      <div className="flex flex-wrap gap-2">
        {TOKENS.map(t => (
          <Chip key={t} on={t === token} onClick={() => setToken(t)}>{t}</Chip>
        ))}
      </div>

      <CosmicButton type="submit" variant="primary" size="lg" className="mt-8 w-full" disabled={!trimmed}>
        Join room
      </CosmicButton>
    </form>
  )
}

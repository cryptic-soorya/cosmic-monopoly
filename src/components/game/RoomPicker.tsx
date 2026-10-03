'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CosmicButton } from '@/components/ui/CosmicButton'

// No 0/O/1/I so codes survive being read aloud
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 5

function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

export function RoomPicker() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const cleaned = code.trim().toUpperCase()

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--cosmic-border-bright)] bg-cosmic-deep/80 p-8 shadow-[var(--glow-nebula)] backdrop-blur-md">
        <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-cosmic-ion">Multiplayer</p>
        <h1 className="mt-2 bg-gradient-to-r from-cosmic-nebula via-cosmic-nova to-cosmic-ion bg-clip-text font-display text-3xl font-black uppercase tracking-[0.2em] text-transparent">
          Launch bay
        </h1>

        <CosmicButton variant="primary" size="lg" className="mt-7 w-full" onClick={() => router.push(`/game/${newRoomCode()}`)}>
          Create a room
        </CosmicButton>

        <p className="my-5 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-slate-600">or join one</p>

        <form
          className="flex gap-2"
          onSubmit={e => {
            e.preventDefault()
            if (cleaned) router.push(`/game/${encodeURIComponent(cleaned)}`)
          }}
        >
          <input
            value={code}
            maxLength={12}
            placeholder="Room code"
            onChange={e => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
            className="min-w-0 flex-1 rounded-lg border border-[var(--cosmic-border)] bg-cosmic-void px-3 py-2 font-mono text-sm uppercase tracking-widest text-white outline-none focus:border-[var(--cosmic-border-bright)]"
          />
          <CosmicButton type="submit" variant="ghost" disabled={!cleaned}>Join</CosmicButton>
        </form>

        <p className="mt-6 text-center font-body text-xs text-slate-500">
          Or try the <a className="text-cosmic-ion underline" href="/debug">hot-seat test bench</a>.
        </p>
      </div>
    </main>
  )
}

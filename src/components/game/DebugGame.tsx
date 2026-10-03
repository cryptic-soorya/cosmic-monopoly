'use client'

import { useGameStore } from '@/store/gameStore'
import { StarField } from '@/components/ui/StarField'
import { Arena } from './Arena'
import { SetupScreen } from './SetupScreen'

export function DebugGame() {
  const state = useGameStore(s => s.state)

  return (
    <>
      <StarField />
      {state ? <Arena state={state} /> : <SetupScreen />}
    </>
  )
}

import type { Metadata } from 'next'
import { DebugGame } from '@/components/game/DebugGame'

export const metadata: Metadata = { title: 'Test Bench · Cosmic Monopoly' }

export default function DebugPage() {
  return <DebugGame />
}

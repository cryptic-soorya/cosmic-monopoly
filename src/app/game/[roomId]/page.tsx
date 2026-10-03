import type { Metadata } from 'next'
import { OnlineGame } from '@/components/game/OnlineGame'

export const metadata: Metadata = { title: 'Game · Cosmic Monopoly' }

export default async function GamePage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params
  // key: switching rooms remounts, so no state or socket carries over
  return <OnlineGame key={roomId} roomId={decodeURIComponent(roomId)} />
}

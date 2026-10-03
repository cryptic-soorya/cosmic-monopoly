import type { Metadata } from 'next'
import { StarField } from '@/components/ui/StarField'
import { RoomPicker } from '@/components/game/RoomPicker'

export const metadata: Metadata = { title: 'Lobby · Cosmic Monopoly' }

export default function LobbyPage() {
  return (
    <>
      <StarField />
      <RoomPicker />
    </>
  )
}

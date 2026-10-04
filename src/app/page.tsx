import { StarField } from '@/components/ui/StarField'
import { SmoothScroll } from '@/components/landing/SmoothScroll'
import { Nav, Footer } from '@/components/landing/Nav'
import { Hero } from '@/components/landing/Hero'
import { BoardPreview } from '@/components/landing/BoardPreview'
import { Features } from '@/components/landing/Features'
import { Difficulty } from '@/components/landing/Difficulty'
import { HowToPlay } from '@/components/landing/HowToPlay'
import { FinalCTA } from '@/components/landing/FinalCTA'

// Server Component: it only arranges sections. Everything that needs the browser (Lenis, ScrollTrigger,
// the two WebGL canvases) lives in small client components below it.
export default function Home() {
  return (
    <SmoothScroll>
      <StarField />
      <Nav />
      <main>
        <Hero />
        <BoardPreview />
        <Features />
        <Difficulty />
        <HowToPlay />
        <FinalCTA />
      </main>
      <Footer />
    </SmoothScroll>
  )
}

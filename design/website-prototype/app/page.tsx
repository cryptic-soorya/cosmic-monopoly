// HOME — "/" route. This file is a Server Component: it just arranges sections.
// The interactive pieces inside are client components.
import Hero from "@/components/home/Hero";
import Marquee from "@/components/home/Marquee";
import Features from "@/components/home/Features";
import GalaxyTour from "@/components/home/GalaxyTour";
import Stats from "@/components/home/Stats";
import FinalCTA from "@/components/home/FinalCTA";

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee />
      <Features />
      <GalaxyTour />
      <Stats />
      <FinalCTA />
    </>
  );
}

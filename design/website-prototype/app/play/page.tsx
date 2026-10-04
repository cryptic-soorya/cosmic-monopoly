import PageHeader from "@/components/PageHeader";
import Lobby from "@/components/play/Lobby";

export const metadata = { title: "Play — Cosmopoly" };

export default function PlayPage() {
  return (
    <>
      <PageHeader eyebrow="04 — Mission control" title="Assemble your crew." glow="#3a1d80" />
      <Lobby />
    </>
  );
}

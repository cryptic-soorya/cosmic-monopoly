import PageHeader from "@/components/PageHeader";
import Steps from "@/components/howto/Steps";
import Bots from "@/components/howto/Bots";

export const metadata = { title: "How to Play — Cosmopoly" };

export default function HowToPlayPage() {
  return (
    <>
      <PageHeader eyebrow="03 — Flight manual" title={"Learn in a minute.\nMaster in a lifetime."} glow="#0f6f86" />
      <Steps />
      <Bots />
    </>
  );
}

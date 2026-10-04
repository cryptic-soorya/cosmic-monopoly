// "/properties" route — the folder name IS the URL.
import PageHeader from "@/components/PageHeader";
import PropertyBrowser from "@/components/properties/PropertyBrowser";

export const metadata = { title: "The Board — Cosmopoly" };

export default function PropertiesPage() {
  return (
    <>
      <PageHeader
        eyebrow="02 — The board"
        title={"28 worlds.\nOne empire."}
        sub="Every classic property, reimagined as a corner of the cosmos. Collect a full color system to start building crystal habitats."
      />
      <PropertyBrowser />
    </>
  );
}

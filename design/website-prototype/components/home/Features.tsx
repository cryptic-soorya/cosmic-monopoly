import Reveal from "../Reveal";
import TiltCard from "../TiltCard";

const FEATURES = [
  { title: "Physics Dice", body: "Real rigid-body dice, powered by Rapier. Every roll tumbles, bounces and lands for real.", color: "#3EE6FF" },
  { title: "Live Multiplayer", body: "Create a room, share a code, play in real time. Turn state syncs instantly across devices.", color: "#8B5CFF" },
  { title: "AI Rivals", body: "Easy, Medium and Hard bots. Hard bots negotiate trades with an actual language model.", color: "#FF4FD8" },
  { title: "A 3D Galaxy", body: "Glowing orb tokens cast light on the board. Crystal hotels. Nebula skies. Pure spectacle.", color: "#FFC56B" },
];

export default function Features() {
  return (
    <section className="section">
      <Reveal>
        <p className="eyebrow" style={{ color: "var(--nebula)" }}>01 — Why Cosmopoly</p>
        <h2 className="h2" style={{ marginTop: 16, maxWidth: 760 }}>A board game that feels like a launch.</h2>
      </Reveal>

      <Reveal stagger={0.15} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 24, marginTop: 56 }}>
        {FEATURES.map((f) => (
          <TiltCard key={f.title} color={f.color}
            style={{
              borderRadius: 24, padding: "36px 32px", height: "100%",
              background: `linear-gradient(180deg, ${f.color}24, rgba(22,18,58,.6))`,
              border: `1px solid ${f.color}4d`,
            }}>
            <div style={{ width: 48, height: 44, borderRadius: 14, background: `${f.color}26`, display: "grid", placeItems: "center", marginBottom: 24 }}>
              <span style={{ width: 20, height: 20, borderRadius: "50%", background: `radial-gradient(circle at 35% 35%, #fff, ${f.color})`, boxShadow: `0 0 16px ${f.color}` }} />
            </div>
            <h3 style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: 22 }}>{f.title}</h3>
            <p className="muted" style={{ marginTop: 14, lineHeight: 1.6 }}>{f.body}</p>
          </TiltCard>
        ))}
      </Reveal>
    </section>
  );
}

const ITEMS = [
  { key: "OPEN", label: "Open slots", icon: "📋", tone: "stat--slate" },
  { key: "CLAIMED", label: "Ready to go", icon: "⏳", tone: "stat--amber" },
  { key: "ACTIVE", label: "On break now", icon: "☕", tone: "stat--cyan" },
  { key: "DONE", label: "Completed", icon: "✅", tone: "stat--emerald" },
];

export default function StatsStrip({ slots }) {
  if (!slots || slots.length === 0) return null;

  const counts = slots.reduce((acc, s) => {
    acc[s.status] = (acc[s.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <section className="stats-strip" aria-label="Schedule summary">
      {ITEMS.map((item) => (
        <div key={item.key} className={`stat-card ${item.tone}`}>
          <span className="stat-icon" aria-hidden="true">
            {item.icon}
          </span>
          <div>
            <div className="stat-num">{counts[item.key] || 0}</div>
            <div className="stat-label">{item.label}</div>
          </div>
        </div>
      ))}
    </section>
  );
}
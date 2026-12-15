import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const DEFAULT_ROSTER = [
  { employeeId: "26100518", name: "Laborada, John Joseph", gmail: "", role: "admin" },
  { employeeId: "26100523", name: "Muit, Deniza", gmail: "", role: "member" },
  { employeeId: "26100524", name: "Alesna, Jovelyn Niña", gmail: "", role: "member" },
  { employeeId: "26100521", name: "Segarino, Camille Shane", gmail: "", role: "member" },
  { employeeId: "26100526", name: "Taboco, Crisanta", gmail: "", role: "member" },
  { employeeId: "26100511", name: "Estrada, Desehrie", gmail: "", role: "member" },
  { employeeId: "26100516", name: "Serbano, Jade", gmail: "", role: "member" },
  { employeeId: "26100510", name: "Resurrecion, Rochelle Mae", gmail: "", role: "member" },
  { employeeId: "26100512", name: "Lunday, Bliss Mikaela", gmail: "", role: "member" },
  { employeeId: "26100522", name: "Renejane, Juliana", gmail: "", role: "member" },
  { employeeId: "26090148", name: "Pacanza, Juvy Mae", gmail: "", role: "member" },
  { employeeId: "26100513", name: "Artajo, Abegail", gmail: "", role: "member" },
  { employeeId: "26090142", name: "Beraño, Jeffrey", gmail: "", role: "member" },
  { employeeId: "26100514", name: "Trina, Castillo", gmail: "", role: "member" },
  { employeeId: "26112301", name: "Villaraso Sheilou Rose", gmail: "", role: "member" },
  { employeeId: "26112302", name: "Lapinoria Jan Trisha", gmail: "", role: "member" },
  { employeeId: "26112303", name: "Villahermosa Hazel Marie", gmail: "", role: "member" },
];

function cleanCell(val) {
  return (val || "")
    .replace(/^\uFEFF/, "")
    .replace(/\u00A0/g, " ")
    .replace(/^"+|"+$/g, "")
    .trim();
}

function parseCSVRow(row) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    if (char === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      cells.push(cleanCell(current));
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(cleanCell(current));
  return cells;
}

function normalizeSlot(row) {
  return {
    id: row.id,
    group: row.group,
    mins: Number(row.mins) || 10,
    time: row.time,
    name: row.name || "",
    status: row.status || "OPEN",
    startTime: row.start_time ? Number(row.start_time) : null,
  };
}

export default function App() {
  const [roster, setRoster] = useState(DEFAULT_ROSTER);
  const [rosterSource, setRosterSource] = useState("Built-in default roster");
  const [loginInput, setLoginInput] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [loginError, setLoginError] = useState("");

  const [slots, setSlots] = useState([]);
  const [syncStatus, setSyncStatus] = useState(
    supabase ? "Connecting to Supabase..." : "Missing VITE_SUPABASE_URL or KEY"
  );
  const [modMode, setModMode] = useState(false);
  const [now, setNow] = useState(Date.now());

  const [group, setGroup] = useState("1st Break");
  const [time, setTime] = useState("2:00");
  const [mins, setMins] = useState(10);

  const GOOGLE_SHEET_CSV_URL = "";

  // Load employee roster from Google Sheet if configured
  useEffect(() => {
    if (!GOOGLE_SHEET_CSV_URL.trim()) {
      setRosterSource(`Built-in default roster (${DEFAULT_ROSTER.length} users)`);
      return;
    }

    setRosterSource("Loading from Google Sheet...");
    fetch(GOOGLE_SHEET_CSV_URL.trim())
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((csvText) => {
        const lines = csvText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);

        if (lines.length <= 1) throw new Error("Sheet has no data rows");

        const parsed = lines
          .slice(1)
          .map((row) => {
            const [employeeId, name, gmail, role] = parseCSVRow(row);
            return {
              employeeId,
              name,
              gmail: gmail.toLowerCase(),
              role: (role || "member").toLowerCase(),
            };
          })
          .filter((emp) => emp.employeeId);

        if (parsed.length > 0) {
          setRoster(parsed);
          setRosterSource(`Google Sheet (${parsed.length} users loaded)`);
        }
      })
      .catch((err) => {
        console.error("Failed to load Google Sheet roster:", err);
        setRosterSource("Sheet load failed — using default roster");
      });
  }, []);

  // Fetch initial break_slots and subscribe to real-time updates
  useEffect(() => {
    if (!supabase) return;

    let active = true;

    async function loadSlots() {
      const { data, error } = await supabase
        .from("break_slots")
        .select("*")
        .order("id", { ascending: true });

      if (!active) return;
      if (error) {
        console.error("Error loading slots:", error);
        setSyncStatus("Database read error");
        return;
      }
      setSlots((data || []).map(normalizeSlot));
      setSyncStatus("Live");
    }

    loadSlots();

    const channel = supabase
      .channel("break-slots-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "break_slots" },
        (payload) => {
          if (!active) return;
          if (payload.eventType === "INSERT") {
            const incoming = normalizeSlot(payload.new);
            setSlots((prev) =>
              prev.some((s) => s.id === incoming.id) ? prev : [...prev, incoming]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = normalizeSlot(payload.new);
            setSlots((prev) =>
              prev.map((s) => (s.id === updated.id ? updated : s))
            );
          } else if (payload.eventType === "DELETE") {
            const deletedId = payload.old?.id;
            if (deletedId !== undefined) {
              setSlots((prev) => prev.filter((s) => s.id !== deletedId));
            }
          }
        }
      )
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") setSyncStatus("Live");
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  // Tick every second for active timers
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  function handleLogin(e) {
    e.preventDefault();
    const query = cleanCell(loginInput).toLowerCase();
    if (!query) return;

    const found = roster.find(
      (emp) =>
        cleanCell(emp.employeeId).toLowerCase() === query ||
        (emp.gmail && cleanCell(emp.gmail).toLowerCase() === query)
    );

    if (!found) {
      setLoginError(`"${query}" was not found. Check the ID or verify your Google Sheet.`);
      return;
    }
    setCurrentUser(found);
    setLoginError("");
  }

  function handleLogout() {
    setCurrentUser(null);
    setModMode(false);
    setLoginInput("");
  }

  async function patchSlot(slotId, patchFields) {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? {
              ...s,
              ...patchFields,
              startTime:
                patchFields.start_time !== undefined
                  ? patchFields.start_time
                  : s.startTime,
            }
          : s
      )
    );

    if (!supabase) return;
    const { error } = await supabase
      .from("break_slots")
      .update(patchFields)
      .eq("id", slotId);

    if (error) console.error("Failed to update slot:", error);
  }

  function claimSlot(slotId) {
    patchSlot(slotId, { name: currentUser.name, status: "CLAIMED" });
  }

  function punchOut(slotId) {
    patchSlot(slotId, { status: "ACTIVE", start_time: Date.now() });
  }

  function punchIn(slotId) {
    patchSlot(slotId, { status: "DONE", start_time: null });
  }

  function resetSlot(slotId) {
    patchSlot(slotId, { name: "", status: "OPEN", start_time: null });
  }

  async function removeSlot(slotId) {
    setSlots((prev) => prev.filter((s) => s.id !== slotId));
    if (!supabase) return;
    const { error } = await supabase.from("break_slots").delete().eq("id", slotId);
    if (error) console.error("Failed to delete slot:", error);
  }

  function updateTime(slotId, newTime) {
    patchSlot(slotId, { time: newTime });
  }

  async function addSlot(e) {
    e.preventDefault();
    if (!time.trim()) return;

    const newRow = {
      group,
      mins: Number(mins) || 10,
      time: time.trim(),
      name: "",
      status: "OPEN",
      start_time: null,
    };

    setTime("");

    if (!supabase) {
      setSlots((prev) => [...prev, { ...newRow, id: Date.now(), startTime: null }]);
      return;
    }

    const { data, error } = await supabase
      .from("break_slots")
      .insert(newRow)
      .select()
      .single();

    if (error) {
      console.error("Failed to add slot:", error);
      return;
    }

    if (data) {
      const created = normalizeSlot(data);
      setSlots((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created]
      );
    }
  }

  function formatCountdown(slot) {
    if (slot.status !== "ACTIVE" || !slot.startTime) return "";
    const leftMs = slot.mins * 60 * 1000 - (now - slot.startTime);
    const over = leftMs < 0;
    const totalSec = Math.floor(Math.abs(leftMs) / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${over ? "-" : ""}${m}:${s}`;
  }

  if (!currentUser) {
    return (
      <div style={{ maxWidth: 420, margin: "80px auto", fontFamily: "sans-serif", padding: 24, border: "1px solid #ddd", borderRadius: 8 }}>
        <h2 style={{ marginTop: 0 }}>Shift Break Login</h2>
        <p style={{ color: "#555", fontSize: 14 }}>Enter your Employee ID to access the break board.</p>
        <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            type="text"
            placeholder="e.g. 26100523"
            value={loginInput}
            onChange={(e) => setLoginInput(e.target.value)}
            style={{ padding: 10, fontSize: 14 }}
          />
          {loginError && <span style={{ color: "red", fontSize: 13 }}>{loginError}</span>}
          <button type="submit" style={{ padding: 10, fontWeight: "bold", cursor: "pointer" }}>
            Enter Board
          </button>
        </form>
        <div style={{ marginTop: 14, fontSize: 12, color: "#666" }}>
          Roster status: <strong>{rosterSource}</strong>
          <br />
          Realtime sync: <strong>{syncStatus}</strong>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === "admin";
  const groups = ["1st Break", "Lunch", "2nd Break"];

  return (
    <div style={{ maxWidth: 920, margin: "24px auto", fontFamily: "sans-serif", padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", borderBottom: "1px solid #ddd", paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Break & Lunch Timer</h2>
          <small style={{ color: "#555" }}>
            Logged in as <strong>{currentUser.name}</strong> ({currentUser.employeeId}) — Role: <strong>{currentUser.role.toUpperCase()}</strong> — Sync: <strong>{syncStatus}</strong>
          </small>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          {isAdmin && (
            <button
              onClick={() => setModMode(!modMode)}
              style={{ padding: "6px 12px", background: modMode ? "#f59e0b" : "#1e293b", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}
            >
              {modMode ? "Exit Moderator View" : "Moderator View"}
            </button>
          )}
          <button onClick={handleLogout} style={{ padding: "6px 12px", cursor: "pointer" }}>
            Logout
          </button>
        </div>
      </div>

      {isAdmin && modMode && (
        <form onSubmit={addSlot} style={{ marginTop: 14, padding: 12, background: "#fef3c7", borderRadius: 6, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <strong>Add Time Slot:</strong>
          <select value={group} onChange={(e) => setGroup(e.target.value)} style={{ padding: 4 }}>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <input type="text" placeholder="Time (e.g. 4:00)" value={time} onChange={(e) => setTime(e.target.value)} style={{ width: 110, padding: 4 }} />
          <input type="number" value={mins} onChange={(e) => setMins(e.target.value)} style={{ width: 65, padding: 4 }} />
          <span>mins</span>
          <button type="submit" style={{ padding: "5px 10px", cursor: "pointer" }}>+ Add Slot</button>
        </form>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 16, marginTop: 20 }}>
        {groups.map((g) => (
          <div key={g} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}>
            <h3 style={{ marginTop: 0 }}>{g}</h3>
            {slots.filter((s) => s.group === g).map((slot) => {
              const isMySlot = slot.name === currentUser.name;

              return (
                <div key={slot.id} style={{ borderBottom: "1px solid #eee", padding: "10px 0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    {isAdmin && modMode ? (
                      <input
                        type="text"
                        value={slot.time}
                        onChange={(e) => updateTime(slot.id, e.target.value)}
                        style={{ width: 70, padding: 2 }}
                      />
                    ) : (
                      <strong>{slot.time}</strong>
                    )}

                    {slot.status === "DONE" && <span style={{ color: "green", fontWeight: "bold" }}>DONE</span>}
                    {slot.status === "ACTIVE" && <span style={{ color: "#2563eb", fontWeight: "bold" }}>Timer: {formatCountdown(slot)}</span>}
                    {slot.status === "OPEN" && <span style={{ color: "#888" }}>Open</span>}
                    {slot.status === "CLAIMED" && <span style={{ color: "#d97706" }}>Ready</span>}
                  </div>

                  <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{slot.name || "Nobody yet"}</span>

                    <div style={{ display: "flex", gap: 4 }}>
                      {slot.status === "OPEN" && (
                        <button onClick={() => claimSlot(slot.id)}>Pick</button>
                      )}
                      {slot.status === "CLAIMED" && (isMySlot || isAdmin) && (
                        <button onClick={() => punchOut(slot.id)}>Punch Out</button>
                      )}
                      {slot.status === "ACTIVE" && (isMySlot || isAdmin) && (
                        <button onClick={() => punchIn(slot.id)}>Punch In</button>
                      )}

                      {isAdmin && modMode && (
                        <>
                          {slot.status !== "OPEN" && (
                            <button onClick={() => resetSlot(slot.id)} title="Remove employee from slot">
                              Clear
                            </button>
                          )}
                          <button
                            onClick={() => removeSlot(slot.id)}
                            style={{ background: "#ef4444", color: "#fff", border: "none", borderRadius: 3, padding: "2px 6px", cursor: "pointer" }}
                            title="Delete this time slot completely"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
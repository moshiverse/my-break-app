import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

function cleanCell(val) {
  return (val || "")
    .replace(/^\uFEFF/, "")
    .replace(/\u00A0/g, " ")
    .replace(/^"+|"+$/g, "")
    .trim();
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
  const [roster, setRoster] = useState([]);
  const [rosterSource, setRosterSource] = useState(
    supabase ? "Loading roster from Supabase..." : "Missing Supabase env keys"
  );
  const [loginInput, setLoginInput] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [slots, setSlots] = useState([]);
  const [syncStatus, setSyncStatus] = useState(
    supabase ? "Connecting to Supabase..." : "Missing VITE_SUPABASE_URL or KEY"
  );
  const [modMode, setModMode] = useState(false);
  const [now, setNow] = useState(Date.now());

  const [group, setGroup] = useState("1st Break");
  const [time, setTime] = useState("2:00");
  const [mins, setMins] = useState(10);

  async function fetchSupabaseRoster() {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("employees")
      .select("employee_id, name, gmail, role");

    if (error) {
      console.error("Error loading employees:", error);
      setRosterSource(`Supabase roster error: ${error.message}`);
      return null;
    }

    const mapped = (data || []).map((row) => ({
      employeeId: cleanCell(row.employee_id),
      name: cleanCell(row.name),
      gmail: cleanCell(row.gmail).toLowerCase(),
      role: (cleanCell(row.role) || "member").toLowerCase(),
    }));

    setRoster(mapped);
    setRosterSource(`Supabase (${mapped.length} employees loaded)`);
    return mapped;
  }

  // Load employee roster from Supabase on initial load
  useEffect(() => {
    fetchSupabaseRoster();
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

  async function handleLogin(e) {
    e.preventDefault();
    const query = cleanCell(loginInput).toLowerCase();
    if (!query) return;

    setIsLoggingIn(true);
    setLoginError("");

    const freshRoster = await fetchSupabaseRoster();
    const listToSearch = freshRoster !== null ? freshRoster : roster;

    const found = listToSearch.find(
      (emp) =>
        emp.employeeId.toLowerCase() === query ||
        (emp.gmail && emp.gmail === query)
    );

    setIsLoggingIn(false);

    if (!found) {
      setLoginError(`"${query}" was not found in Supabase employees.`);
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
            placeholder="e.g. 26100518"
            value={loginInput}
            onChange={(e) => setLoginInput(e.target.value)}
            style={{ padding: 10, fontSize: 14 }}
          />
          {loginError && <span style={{ color: "red", fontSize: 13 }}>{loginError}</span>}
          <button type="submit" disabled={isLoggingIn} style={{ padding: 10, fontWeight: "bold", cursor: "pointer" }}>
            {isLoggingIn ? "Checking..." : "Enter Board"}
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
import { useState, useEffect, useMemo } from "react";
import { supabase, cleanCell, normalizeSlot } from "./lib/supabase";
import {
  generateIntervalSlots,
  normalizeTimeLabel,
  sortSlotsChronologically,
} from "./utils/timeUtils";
import e1cxLogo from "./assets/image/E1CX.png";
import LoginScreen from "./components/LoginScreen";
import ModeratorPanel from "./components/ModeratorPanel";
import BreakGrid from "./components/BreakGrid";
import StatsStrip from "./components/StatsStrip";
import "./index.css";

const GROUPS = ["1st Break", "Lunch", "2nd Break"];
const THEME_STORAGE_KEY = "e1cx-theme-mode";
const SESSION_STORAGE_KEY = "e1cx-session-user";

function resolveTheme(mode) {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

function loadSavedUser() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.employeeId ? parsed : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [themeMode, setThemeMode] = useState(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) || "system";
    } catch {
      return "system";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // ignore storage errors
    }

    const applyTheme = () => {
      document.documentElement.setAttribute("data-theme", resolveTheme(themeMode));
    };

    applyTheme();

    if (themeMode !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", applyTheme);
    return () => mq.removeEventListener("change", applyTheme);
  }, [themeMode]);

  const [roster, setRoster] = useState([]);
  const [rosterSource, setRosterSource] = useState(
    supabase ? "Loading roster..." : "Missing Supabase env keys"
  );
  const [loginInput, setLoginInput] = useState("");
  // Restored from localStorage so a refresh keeps the user signed in
  const [currentUser, setCurrentUser] = useState(loadSavedUser);
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [slots, setSlots] = useState([]);
  const [syncStatus, setSyncStatus] = useState(
    supabase ? "Connecting..." : "Offline"
  );
  const [bannerError, setBannerError] = useState("");
  const [modMode, setModMode] = useState(false);
  const [now, setNow] = useState(Date.now());

  const [group, setGroup] = useState("1st Break");
  const [startTime, setStartTime] = useState("1:20");
  const [mins, setMins] = useState(10);
  const [slotCount, setSlotCount] = useState(1);
  const [intervalMins, setIntervalMins] = useState(10);

  // Save / clear the session whenever the user changes
  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUser]);

  async function fetchSupabaseRoster() {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("employees")
      .select("employee_id, name, gmail, role");

    if (error) {
      setRosterSource(`Roster error: ${error.message}`);
      return null;
    }

    const mapped = (data || []).map((row) => ({
      employeeId: cleanCell(row.employee_id),
      name: cleanCell(row.name),
      gmail: cleanCell(row.gmail).toLowerCase(),
      role: (cleanCell(row.role) || "member").toLowerCase(),
    }));

    setRoster(mapped);
    setRosterSource(`${mapped.length} team members synced`);
    return mapped;
  }

  // Load the roster, then re-check the saved user against it
  // (picks up role/name changes, and signs out anyone removed from the roster)
  useEffect(() => {
    let active = true;

    (async () => {
      const list = await fetchSupabaseRoster();
      if (!active || !supabase || list === null) return;

      setCurrentUser((prev) => {
        if (!prev) return prev;
        const fresh = list.find((emp) => emp.employeeId === prev.employeeId);
        return fresh || null;
      });
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function loadSlots() {
      setSyncStatus("Syncing...");
      setBannerError("");
      const { data, error } = await supabase
        .from("break_slots")
        .select("*")
        .order("id", { ascending: true });

      if (!active) return;
      if (error) {
        setSyncStatus("Sync error");
        setBannerError(error.message);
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
        if (active && status === "SUBSCRIBED") setSyncStatus("Live");
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const groupedSlots = useMemo(() => {
    const map = {};
    for (const g of GROUPS) {
      map[g] = slots.filter((s) => s.group === g).sort(sortSlotsChronologically);
    }
    return map;
  }, [slots]);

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
      setLoginError(`"${query}" was not found in the employee roster.`);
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
    setBannerError("");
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

    if (error) setBannerError(error.message);
  }

  function claimSlot(slotId) {
    const target = slots.find((s) => s.id === slotId);
    if (!target) return;

    const alreadyInGroup = slots.some(
      (s) =>
        s.group === target.group &&
        s.name === currentUser.name &&
        s.status !== "OPEN"
    );

    if (alreadyInGroup) {
      setBannerError(`You already claimed a slot in ${target.group}.`);
      return;
    }

    patchSlot(slotId, { name: currentUser.name, status: "CLAIMED" });
  }

  // Only the person who owns a slot can punch it (moderators included)
  function isOwnSlot(slotId) {
    const target = slots.find((s) => s.id === slotId);
    return Boolean(target && target.name && target.name === currentUser.name);
  }

  function punchIn(slotId) {
    if (!isOwnSlot(slotId)) {
      setBannerError("You can only punch in on your own break or lunch.");
      return;
    }
    patchSlot(slotId, { status: "ACTIVE", start_time: Date.now() });
  }

  function punchOut(slotId) {
    if (!isOwnSlot(slotId)) {
      setBannerError("You can only punch out on your own break or lunch.");
      return;
    }
    patchSlot(slotId, { status: "DONE", start_time: null });
  }

  function resetSlot(slotId) {
    patchSlot(slotId, { name: "", status: "OPEN", start_time: null });
  }

  async function removeSlot(slotId) {
    setBannerError("");
    setSlots((prev) => prev.filter((s) => s.id !== slotId));
    if (!supabase) return;
    const { error } = await supabase.from("break_slots").delete().eq("id", slotId);
    if (error) setBannerError(error.message);
  }

  function updateTime(slotId, newTime) {
    patchSlot(slotId, { time: normalizeTimeLabel(newTime) });
  }

  async function addSlots(e) {
    e.preventDefault();
    if (!startTime.trim()) return;
    setBannerError("");

    const batch = generateIntervalSlots({
      group,
      startTime,
      mins,
      count: slotCount,
      intervalMins,
    });

    if (!supabase) {
      setSlots((prev) => [
        ...prev,
        ...batch.map((row, idx) => normalizeSlot({ ...row, id: Date.now() + idx })),
      ]);
      return;
    }

    const { data, error } = await supabase
      .from("break_slots")
      .insert(batch)
      .select();

    if (error) {
      setBannerError(error.message);
      return;
    }

    if (data && data.length > 0) {
      const createdList = data.map(normalizeSlot);
      setSlots((prev) => {
        const existingIds = new Set(prev.map((s) => s.id));
        return [...prev, ...createdList.filter((item) => !existingIds.has(item.id))];
      });
    }
  }

  async function resetAllSlots() {
    setBannerError("");
    setSlots((prev) =>
      prev.map((s) => ({ ...s, name: "", status: "OPEN", startTime: null }))
    );

    if (!supabase) return;
    const { error } = await supabase
      .from("break_slots")
      .update({ name: "", status: "OPEN", start_time: null })
      .not("id", "is", null);

    if (error) setBannerError(error.message);
  }

  async function wipeOutAllSlots() {
    setBannerError("");
    setSlots([]);

    if (!supabase) return;
    const { error } = await supabase
      .from("break_slots")
      .delete()
      .not("id", "is", null);

    if (error) setBannerError(error.message);
  }

  if (!currentUser) {
    return (
      <LoginScreen
        loginInput={loginInput}
        setLoginInput={setLoginInput}
        onLogin={handleLogin}
        isLoggingIn={isLoggingIn}
        loginError={loginError}
        rosterSource={rosterSource}
        syncStatus={syncStatus}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
      />
    );
  }

  const isAdmin = currentUser.role === "admin";
  const activeCount = slots.filter((s) => s.status === "ACTIVE").length;
  const overCount = slots.filter((s) => {
    if (s.status !== "ACTIVE") return false;
    const start = Number(s.startTime);
    const total = Number(s.mins) * 60000;
    return start && total && now - start >= total;
  }).length;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-brand-block">
          <img
            src={e1cxLogo}
            alt="Empire One CX"
            className="header-logo-img"
          />
          <div className="header-v-rule" />
          <div className="header-titles">
            <div className="header-title-line">
              <h1>Break &amp; Lunch</h1>
              <span className="e1-pill">Gemporia</span>
              <span className="sync-chip">
                <i className="sync-dot" />
                {syncStatus}
              </span>
            </div>
            <div className="header-subline">
              <span className="user-chip">
                <span className="avatar">
                  {currentUser.name.trim()[0]?.toUpperCase()}
                </span>
                {currentUser.name}
              </span>
              <span>•</span>
              <span className="mono">{currentUser.employeeId}</span>
              <span className="role-badge">{currentUser.role.toUpperCase()}</span>
              {activeCount > 0 && (
                <>
                  <span>•</span>
                  <span className="active-count">{activeCount} active</span>
                </>
              )}
              {overCount > 0 && (
                <span className="over-count">{overCount} overbreak</span>
              )}
            </div>
          </div>
        </div>

        <div className="header-actions">
          <div className="theme-switcher" role="group" aria-label="Theme mode">
            {["light", "dark", "system"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setThemeMode(mode)}
                className={`theme-btn ${themeMode === mode ? "is-selected" : ""}`}
              >
                {mode[0].toUpperCase() + mode.slice(1)}
              </button>
            ))}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setModMode((prev) => !prev)}
              className={`action-btn action-btn--sm ${
                modMode ? "action-btn--amber" : "action-btn--grad"
              }`}
            >
              {modMode ? "Exit Mod" : "Moderator View"}
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="action-btn action-btn--logout action-btn--sm"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="app-main">
        {bannerError && <div className="banner-alert">{bannerError}</div>}

        {isAdmin && modMode && (
          <ModeratorPanel
            groups={GROUPS}
            group={group}
            setGroup={setGroup}
            startTime={startTime}
            setStartTime={setStartTime}
            mins={mins}
            setMins={setMins}
            slotCount={slotCount}
            setSlotCount={setSlotCount}
            intervalMins={intervalMins}
            setIntervalMins={setIntervalMins}
            onAddSlots={addSlots}
            onResetAllSlots={resetAllSlots}
            onWipeOutAllSlots={wipeOutAllSlots}
            totalSlots={slots.length}
          />
        )}

        <StatsStrip slots={slots} />

        <BreakGrid
          groups={GROUPS}
          groupedSlots={groupedSlots}
          currentUser={currentUser}
          isAdmin={isAdmin}
          modMode={modMode}
          now={now}
          onClaim={claimSlot}
          onPunchIn={punchIn}
          onPunchOut={punchOut}
          onResetSlot={resetSlot}
          onRemoveSlot={removeSlot}
          onUpdateTime={updateTime}
        />
      </main>
    </div>
  );
}
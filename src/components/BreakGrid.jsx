import { formatCountdown } from "../utils/timeUtils";

const STATUS_CONFIG = {
  OPEN: { label: "Open", tone: "tone-neutral" },
  CLAIMED: { label: "Ready", tone: "tone-amber" },
  ACTIVE: { label: "On Break / Lunch", tone: "tone-blue" },
  DONE: { label: "Done", tone: "tone-emerald" },
};

const COLUMN_META = {
  "1st Break": { tone: "col--violet", icon: "☕" },
  Lunch: { tone: "col--teal", icon: "🍽️" },
  "2nd Break": { tone: "col--sky", icon: "🌙" },
};

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function progressPct(slot, now) {
  const start = Number(slot.startTime);
  const total = Number(slot.mins) * 60000;
  if (!start || !total) return 0;
  return Math.max(0, ((now - start) / total) * 100);
}

// Milliseconds past the allowed time, or null if still within time
function getOverMs(slot, now) {
  if (slot.status !== "ACTIVE") return null;
  const start = Number(slot.startTime);
  const total = Number(slot.mins) * 60000;
  if (!start || !total) return null;
  const over = now - start - total;
  return over >= 0 ? over : null;
}

function formatOvertime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `+${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function BreakGrid({
  groups,
  groupedSlots,
  currentUser,
  isAdmin,
  modMode,
  now,
  onClaim,
  onPunchIn,
  onPunchOut,
  onResetSlot,
  onRemoveSlot,
  onUpdateTime,
}) {
  const hasSlots = groups.some((g) => (groupedSlots[g] || []).length > 0);

  if (!hasSlots) {
    return (
      <section className="empty-canvas">
        <h3>No time slots on the board</h3>
        <p>
          {isAdmin
            ? "Open Moderator View to generate interval slots or add individual times."
            : "Break and lunch time slots will appear here once scheduled by a moderator."}
        </p>
      </section>
    );
  }

  return (
    <section className="board-columns" aria-label="Break and Lunch Schedule">
      {groups.map((groupName) => {
        const items = groupedSlots[groupName] || [];
        const colMeta = COLUMN_META[groupName] || { tone: "", icon: "⏱️" };

        return (
          <div key={groupName} className={`board-col ${colMeta.tone}`}>
            <div className="board-col-header">
              <div className="board-col-title">
                <span className="col-icon" aria-hidden="true">
                  {colMeta.icon}
                </span>
                <h2>{groupName}</h2>
              </div>
              <span className="board-col-count">{items.length}</span>
            </div>

            {items.length === 0 ? (
              <div className="board-col-empty">No slots scheduled</div>
            ) : (
              <div className="slot-list">
                {items.map((slot) => {
                  const isMine = slot.name === currentUser.name;
                  const meta = STATUS_CONFIG[slot.status] || STATUS_CONFIG.OPEN;
                  const pct = slot.status === "ACTIVE" ? progressPct(slot, now) : 0;
                  const overMs = getOverMs(slot, now);
                  const isOver = overMs !== null;

                  return (
                    <article
                      key={slot.id}
                      data-status={slot.status}
                      className={[
                        "slot-tile",
                        isMine ? "slot-tile--mine" : "",
                        slot.status === "ACTIVE" ? "slot-tile--active" : "",
                        isOver ? "slot-tile--over" : "",
                        slot.status === "DONE" ? "slot-tile--done" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <div className="slot-tile-top">
                        <div className="slot-clock">
                          {isAdmin && modMode ? (
                            <input
                              type="text"
                              defaultValue={slot.time}
                              onBlur={(e) => {
                                const nextVal = e.target.value.trim();
                                if (nextVal && nextVal !== slot.time) {
                                  onUpdateTime(slot.id, nextVal);
                                }
                              }}
                              className="field field--xs"
                            />
                          ) : (
                            <span className="slot-time-val">{slot.time}</span>
                          )}
                          <span className="slot-mins-val">{slot.mins}m</span>
                        </div>

                        <span
                          className={`status-badge ${
                            isOver ? "tone-over" : meta.tone
                          }`}
                        >
                          {isOver
                            ? `${formatOvertime(overMs)} OVER`
                            : slot.status === "ACTIVE"
                            ? formatCountdown(slot, now)
                            : meta.label}
                        </span>
                      </div>

                      {slot.status === "ACTIVE" && (
                        <div
                          className={`slot-progress ${isOver ? "is-over" : ""}`}
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.min(100, Math.round(pct))}
                        >
                          <span
                            className="slot-progress-fill"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      )}

                      <div className="slot-tile-bottom">
                        <div className="slot-who">
                          {slot.name ? (
                            <span className="avatar avatar--sm" aria-hidden="true">
                              {getInitials(slot.name)}
                            </span>
                          ) : (
                            <span
                              className="avatar avatar--sm avatar--empty"
                              aria-hidden="true"
                            >
                              +
                            </span>
                          )}
                          <span
                            className={
                              slot.name ? "slot-person" : "slot-person--open"
                            }
                          >
                            {slot.name || "Available"}
                          </span>
                          {isMine && <span className="you-tag">You</span>}
                        </div>

                        <div className="slot-controls">
                          {slot.status === "OPEN" && (
                            <button
                              type="button"
                              onClick={() => onClaim(slot.id)}
                              className="action-btn action-btn--cyan action-btn--xs"
                            >
                              Pick
                            </button>
                          )}

                          {slot.status === "CLAIMED" && (isMine || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => onPunchIn(slot.id)}
                              className="action-btn action-btn--emerald action-btn--xs"
                              title="Punch in when starting break or lunch"
                            >
                              Punch In
                            </button>
                          )}

                          {slot.status === "ACTIVE" && (isMine || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => onPunchOut(slot.id)}
                              className="action-btn action-btn--orange action-btn--xs"
                              title="Punch out when finished"
                            >
                              Punch Out
                            </button>
                          )}

                          {isAdmin && modMode && (
                            <>
                              {slot.status !== "OPEN" && (
                                <button
                                  type="button"
                                  onClick={() => onResetSlot(slot.id)}
                                  className="action-btn action-btn--ghost action-btn--xs"
                                  title="Reset slot to open"
                                >
                                  Clear
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onRemoveSlot(slot.id)}
                                className="action-btn action-btn--danger-ghost action-btn--xs"
                                title="Delete slot"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
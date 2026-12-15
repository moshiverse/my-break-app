import { useState, useEffect } from "react";

export default function ModeratorPanel({
  groups,
  group,
  setGroup,
  startTime,
  setStartTime,
  mins,
  setMins,
  slotCount,
  setSlotCount,
  intervalMins,
  setIntervalMins,
  onAddSlots,
  onResetAllSlots,
  onWipeOutAllSlots,
  totalSlots,
}) {
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const countNum = Math.max(1, Number(slotCount) || 1);

  useEffect(() => {
    if (totalSlots === 0) {
      setConfirmWipe(false);
      setConfirmReset(false);
    }
  }, [totalSlots]);

  function startReset() {
    setConfirmWipe(false); // only one confirmation open at a time
    setConfirmReset(true);
  }

  function startWipe() {
    setConfirmReset(false);
    setConfirmWipe(true);
  }

  function handleConfirmReset() {
    setConfirmReset(false);
    onResetAllSlots();
  }

  function handleConfirmWipe() {
    setConfirmWipe(false);
    onWipeOutAllSlots();
  }

  return (
    <section className="mod-bar" aria-label="Moderator controls">
      <form onSubmit={onAddSlots} className="mod-generator">
        <select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          className="field field--sm"
        >
          {groups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <label className="mod-field">
          <span>Start</span>
          <input
            type="text"
            placeholder="1:20 or 3.30"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="field field--sm"
            style={{ width: 102 }}
          />
        </label>

        <label className="mod-field">
          <span>Duration</span>
          <input
            type="number"
            min={1}
            max={180}
            value={mins}
            onChange={(e) => setMins(e.target.value)}
            className="field field--sm"
            style={{ width: 66 }}
          />
          <span className="unit-tag">m</span>
        </label>

        <label className="mod-field">
          <span>Slots</span>
          <input
            type="number"
            min={1}
            max={50}
            value={slotCount}
            onChange={(e) => setSlotCount(e.target.value)}
            className="field field--sm"
            style={{ width: 62 }}
          />
        </label>

        <label className="mod-field">
          <span>Interval</span>
          <input
            type="number"
            min={1}
            max={180}
            value={intervalMins}
            onChange={(e) => setIntervalMins(e.target.value)}
            className="field field--sm"
            style={{ width: 66 }}
          />
          <span className="unit-tag">m</span>
        </label>

        <button type="submit" className="action-btn action-btn--grad action-btn--sm">
          + Add {countNum > 1 ? `${countNum} Slots` : "Slot"}
        </button>
      </form>

      <div className="mod-bulk">
        {!confirmReset ? (
          <button
            type="button"
            onClick={startReset}
            disabled={totalSlots === 0}
            className="action-btn action-btn--subtle action-btn--sm"
          >
            Reset to Open
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="action-btn action-btn--amber action-btn--sm"
              title="Clears every name and status. The times stay."
            >
              Confirm Reset ({totalSlots})
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="action-btn action-btn--subtle action-btn--sm"
            >
              Cancel
            </button>
          </>
        )}

        {!confirmWipe ? (
          <button
            type="button"
            onClick={startWipe}
            disabled={totalSlots === 0}
            className="action-btn action-btn--rose action-btn--sm"
          >
            Delete All Slots
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleConfirmWipe}
              className="action-btn action-btn--rose action-btn--sm"
              title="Permanently deletes every slot."
            >
              Confirm Delete ({totalSlots})
            </button>
            <button
              type="button"
              onClick={() => setConfirmWipe(false)}
              className="action-btn action-btn--subtle action-btn--sm"
            >
              Cancel
            </button>
          </>
        )}
      </div>
    </section>
  );
}
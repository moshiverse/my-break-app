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
  const countNum = Math.max(1, Number(slotCount) || 1);

  useEffect(() => {
    if (totalSlots === 0) setConfirmWipe(false);
  }, [totalSlots]);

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
        <button
          type="button"
          onClick={() => {
            setConfirmWipe(false);
            onResetAllSlots();
          }}
          disabled={totalSlots === 0}
          className="action-btn action-btn--subtle action-btn--sm"
        >
          Reset to Open
        </button>

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            disabled={totalSlots === 0}
            className="action-btn action-btn--rose action-btn--sm"
          >
            Wipe Out All Slots
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleConfirmWipe}
              className="action-btn action-btn--rose action-btn--sm"
            >
              Confirm Wipe ({totalSlots})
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
import e1cxLogo from "../assets/image/E1CX.png";

export default function LoginScreen({
  loginInput,
  setLoginInput,
  onLogin,
  isLoggingIn,
  loginError,
  rosterSource,
  syncStatus,
  themeMode,
  onChangeTheme,
}) {
  return (
    <div className="login-canvas">
      <header className="login-corner-bar">
        <img
          src={e1cxLogo}
          alt="Empire One CX"
          className="corner-brand-logo"
        />

        <div className="theme-switcher" role="group" aria-label="Theme mode">
          {["light", "dark", "system"].map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeTheme(mode)}
              className={`theme-btn ${themeMode === mode ? "is-selected" : ""}`}
            >
              {mode[0].toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      </header>

      <main className="login-center">
        <div className="login-card-clean">
          <p className="login-eyebrow">Enter your shift credentials</p>
          <h1 className="login-heading">Break &amp; Lunch Zzzz</h1>

          <form onSubmit={onLogin} className="login-form-clean">
            <input
              type="text"
              placeholder="Employee ID or Gmail"
              value={loginInput}
              onChange={(e) => setLoginInput(e.target.value)}
              className="input-clean"
              autoFocus
            />

            {loginError && <div className="error-msg">{loginError}</div>}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="btn-clean btn-clean--primary"
            >
              {isLoggingIn ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="login-foot-clean">
            <span>{rosterSource}</span>
            <span>·</span>
            <span>{syncStatus}</span>
          </div>
        </div>
      </main>
    </div>
  );
}
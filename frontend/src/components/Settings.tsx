import { useState, type ReactNode } from "react";
import { LoginHistory, PasswordForm, type Account } from "./OperatorAccount";

export default function Settings({
  account,
  admin,
  themeControl,
  onSignOut,
  busy,
  demo = false,
}: {
  account: Account;
  admin: boolean;
  themeControl: ReactNode;
  onSignOut: () => Promise<void>;
  busy: boolean;
  demo?: boolean;
}) {
  const [showHistory, setShowHistory] = useState(false);
  return (
    <div className="settings-page">
      <section className="panel settings-appearance">
        <h2>화면</h2>
        {themeControl}
      </section>
      <PasswordForm demo={demo} required={false} onChanged={() => {}} />
      <section className="panel settings-account">
        <h2>계정</h2>
        <div className="settings-account-row">
          <div>
            <strong>{account.nickname}</strong>
            <p>
              {account.username} · {admin ? "관리자" : "운영진"}
            </p>
          </div>
          <button onClick={() => void onSignOut()} disabled={busy}>
            {demo ? "샘플 초기화" : busy ? "로그아웃 중…" : "로그아웃"}
          </button>
        </div>
        {account.canReadLogins && (
          <button
            className="settings-history-toggle"
            aria-expanded={showHistory}
            aria-controls="settings-login-history"
            onClick={() => setShowHistory((value) => !value)}
          >
            접속 기록 {showHistory ? "접기" : "보기"}
          </button>
        )}
      </section>
      {account.canReadLogins && (
        <div id="settings-login-history" hidden={!showHistory}>
          {showHistory && <LoginHistory demo={demo} />}
        </div>
      )}
    </div>
  );
}

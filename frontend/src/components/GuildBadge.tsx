import type { State } from "../lib/domain";
export default function GuildBadge({
  guild,
  departed = false,
}: {
  departed?: boolean;
  guild: State["members"][number]["guild"];
}) {
  return (
    <>
    <span
      className={`guild-badge ${guild === "지존" ? "guild-jijon" : guild === "좀쓴" ? "guild-jomsseun" : "guild-honey"}`}
    >
      {guild}
    </span>
    {departed && <span className="guild-badge departed-badge">탈퇴</span>}
    </>
  );
}

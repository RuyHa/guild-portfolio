import type { ThemePreference } from "../theme";

export default function ThemeControl({
  theme,
  onChange,
}: {
  theme: ThemePreference;
  onChange: (theme: ThemePreference) => void;
}) {
  return (
    <label className="theme-control">
      화면 모드
      <select
        value={theme}
        onChange={(event) => onChange(event.target.value as ThemePreference)}
      >
        <option value="system">기기 설정</option>
        <option value="light">라이트</option>
        <option value="dark">다크</option>
      </select>
    </label>
  );
}

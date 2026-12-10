export default function CharacterSpec({ name }: { name: string }) {
  if (/^샘플모험가\d{2}$/.test(name)) return <span className="muted">가상 캐릭터</span>;
  return (
    <a className="character-spec" href={`https://mkk.gg/char/scania2/${encodeURIComponent(name)}`}
      target="_blank" rel="noopener noreferrer" aria-label={`${name} mkk연결 (새 탭)`}>
      mkk연결
    </a>
  );
}

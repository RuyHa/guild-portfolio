import { useState } from 'react';
import { characterPortrait } from '../lib/islands';

export default function CharacterPortrait({ name, decorative = false }: { name: string; decorative?: boolean }) {
  const [failedName, setFailedName] = useState<string | null>(null);
  return failedName === name
    ? <span className="portrait-fallback" role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : `${name} 이미지 없음`} aria-hidden={decorative || undefined}>{name.slice(0, 1)}</span>
    : <img className="character-portrait" src={characterPortrait(name)} alt={decorative ? '' : `${name} 캐릭터`}
        loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedName(name)} />;
}

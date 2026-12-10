import { useEffect, useRef, useState } from "react";
import winterMusic from "./audio/winter-plaza.mp3";

const volumeKey = "jijon-islands-music-volume";
function savedVolume() {
  try {
    const value = localStorage.getItem(volumeKey);
    if (value !== null && value.trim() !== "") {
      const n = Number(value);
      if (Number.isFinite(n)) return Math.max(0, Math.min(100, n));
    }
  } catch {
    /* Music still works with browser storage disabled. */
  }
  return 35;
}

export default function IslandMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const graph = useRef<{
    context: AudioContext;
    gain: GainNode;
    source: MediaElementAudioSourceNode;
  } | null>(null);
  const [volume, setVolume] = useState(savedVolume);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const player = audio.current!;
    const hidden = () => {
      if (document.hidden) player.pause();
    };
    const leaving = () => player.pause();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", leaving);
      player.pause();
      if (graph.current) {
        graph.current.source.disconnect();
        graph.current.gain.disconnect();
        void graph.current.context.close().catch(() => {});
        graph.current = null;
      }
    };
  }, []);

  async function toggle() {
    const player = audio.current!;
    if (!player.paused) {
      player.pause();
      return;
    }
    setError("");
    setBusy(true);
    try {
      if (!graph.current) {
        const Constructor =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!Constructor) throw Error("audio unsupported");
        const context = new Constructor();
        const gain = context.createGain();
        const source = context.createMediaElementSource(player);
        gain.gain.value = volume / 100;
        source.connect(gain).connect(context.destination);
        context.onstatechange = () => {
          if (context.state !== "running") player.pause();
        };
        graph.current = { context, gain, source };
      }
      // Start both APIs inside this click's user gesture, including on mobile Safari.
      await Promise.all([graph.current.context.resume(), player.play()]);
      if (document.hidden) player.pause();
    } catch {
      player.pause();
      setError("음악을 재생하지 못했어요. 다시 눌러주세요.");
    } finally {
      setBusy(false);
    }
  }
  function changeVolume(value: number) {
    setVolume(value);
    if (graph.current)
      graph.current.gain.gain.setTargetAtTime(
        value / 100,
        graph.current.context.currentTime,
        0.04,
      );
    try {
      localStorage.setItem(volumeKey, String(value));
    } catch {
      /* Optional preference only. */
    }
  }
  return (
    <div className="island-music">
      <audio
        ref={audio}
        src={winterMusic}
        loop
        preload="none"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setBusy(false);
          setError("음악을 불러오지 못했어요. 다시 눌러주세요.");
        }}
      />
      <div className="island-music-controls">
        <button
          type="button"
          className="island-music-toggle"
          onClick={() => void toggle()}
          disabled={busy}
          aria-pressed={playing}
          aria-label={playing ? "크리스마스 음악 끄기" : "크리스마스 음악 켜기"}
          title="겨울 광장의 작은 종 · 크리스마스 오르골"
        >
          <span aria-hidden="true">{playing ? "♫" : "♪"}</span>
          {busy ? "준비 중" : playing ? "음악 끄기" : "음악 켜기"}
        </button>
        <label className="island-music-volume">
          <span>볼륨</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={volume}
            aria-label="배경음악 볼륨"
            aria-valuetext={`${volume}%`}
            onChange={(event) => changeVolume(Number(event.target.value))}
          />
        </label>
      </div>
      {error && (
        <p className="island-music-error" role="status">
          {error}
        </p>
      )}
    </div>
  );
}

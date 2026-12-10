import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { client } from "../lib/api";

type Note = { id: string; member_id: string; author_name: string; body: string; created_at: string; can_delete: boolean };
const Notes = createContext<{ byMember: Map<string, Note[]>; refresh: () => void } | null>(null);

export function MemberNotesProvider({ children, demo = false }: { children: ReactNode; demo?: boolean }) {
  const [byMember, setByMember] = useState(new Map<string, Note[]>());
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const refresh = () => setRevision(n => n + 1);
  useEffect(() => {
    if (demo || !client) return;
    let active = true;
    async function load() {
      const { data, error } = await client!.rpc("member_note_comments");
      if (!active) return;
      setError(error?.message ?? "");
      if (error) return;
      const groups = new Map<string, Note[]>();
      for (const note of data as Note[]) {
        const list = groups.get(note.member_id);
        if (list) list.push(note);
        else groups.set(note.member_id, [note]);
      }
      setByMember(groups);
    }
    void load();
    return () => { active = false; };
  }, [revision, demo]);
  return <Notes.Provider value={{byMember,refresh}}>
    {error && <p role="alert">{error} <button onClick={refresh}>메모 다시 조회</button></p>}
    {children}
  </Notes.Provider>;
}

export default function MemberNotes({ id, name, expanded = false }: { id: string; name: string; expanded?: boolean }) {
  const { byMember, refresh } = useContext(Notes)!;
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (!draft.trim() || busy) return;
    setBusy(true);
    const result = await client!.rpc("add_guild_member_note", {
      note_id: requestId, target_member: id, note_body: draft.trim(),
    });
    setBusy(false);
    setError(result.error?.message ?? "");
    if (result.error) return;
    setDraft("");
    setWriting(false);
    refresh();
  }
  async function remove(note: Note) {
    if (busy || !window.confirm(name + "의 이 메모를 삭제할까요?")) return;
    setBusy(true);
    const result = await client!.rpc("delete_guild_member_note", {note_id:note.id});
    setBusy(false);
    setError(result.error?.message ?? "");
    refresh();
  }
  if (!client) return null;
  return <div className="member-comments" aria-label={name + " 메모"}>
    {(byMember.get(id) ?? []).map(note => <div className="comment-line" key={note.id}>
      <span>{note.body} <strong title={new Date(note.created_at).toLocaleString("ko-KR", {timeZone:"Asia/Seoul"})}>- {note.author_name}</strong></span>
      {note.can_delete && <button type="button" disabled={busy} onClick={() => void remove(note)}>삭제</button>}
    </div>)}
    {expanded || writing ? <form onSubmit={e => { e.preventDefault(); void save(); }}>
      <textarea aria-label={name + " 새 메모"} placeholder="메모를 입력하세요" rows={3} value={draft} autoFocus={!expanded} disabled={busy}
        onChange={e => { setDraft(e.target.value); setRequestId(crypto.randomUUID()); }} />
      <button disabled={busy || !draft.trim()}>등록</button>
      {!expanded && <button type="button" disabled={busy} onClick={() => setWriting(false)}>취소</button>}
    </form> : <button type="button" className="comment-add" onClick={() => setWriting(true)}>메모 작성</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

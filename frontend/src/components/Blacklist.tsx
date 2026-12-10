import { useRef, useState, type FormEvent } from "react";
import type { Blacklist, State } from "../lib/domain";
import type { Submit } from "./Operations";

const key = (name: string) => name.trim().normalize("NFC").toLowerCase();

export default function BlacklistPanel({ state, submit, busy, canDelete }: {
  state: State; submit: Submit; busy: boolean; canDelete: boolean;
}) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(true);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const manageDialog = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState("");
  const selected = state.blacklist.find(entry => entry.id === selectedId);

  function manage(entry: Blacklist) {
    setSelectedId(entry.id);
    setReason(entry.reason);
    setError("");
    manageDialog.current?.showModal();
  }
  async function saveReason(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    try {
      await submit("blacklist", { id: selected.id, reason });
      manageDialog.current?.close();
    } catch (e) {
      setError(typeof e === "object" && e && "message" in e ? String(e.message) : "저장하지 못했습니다.");
    }
  }
  function changeStatus(entry: Blacklist) {
    if (busy || !confirm(`‘${entry.name}’ 기록을 ${entry.active ? "해제" : "재등록"}할까요?`)) return;
    void submit("blacklist", { id: entry.id, active: !entry.active }).catch(() => {});
  }
  function remove(entry: Blacklist) {
    if (busy || !canDelete || entry.active) return;
    if (confirm(`‘${entry.name}’ 기록을 완전 삭제할까요? 삭제하면 복구할 수 없습니다.`))
      void submit("blacklist_delete", { id: entry.id }).catch(() => {});
  }
  const entries = state.blacklist;
  const query = key(search);
  const matches = entries.filter(b => b.active === active && key(b.name).includes(query));
  const existing = (value: string) => entries.find(b => key(b.name) === key(value));
  const duplicate = existing(name);
  const opposite = existing(search);

  function open(initial = "") {
    setName(initial);
    setReason("");
    setError("");
    dialog.current?.showModal();
  }
  function show(entry: Blacklist) {
    setActive(entry.active);
    setSearch(entry.name);
    dialog.current?.close();
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || duplicate || busy) return;
    try {
      await submit("blacklist", { name: name.trim().normalize("NFC"), reason: reason.trim(), category: "기타" });
      setSearch(name.trim());
      setActive(true);
      dialog.current?.close();
    } catch (e) {
      setError(typeof e === "object" && e && "message" in e ? String(e.message) : "등록하지 못했습니다.");
    }
  }
  return <section className="panel blacklist-panel">
    <div className="toolbar">
      <input type="search" aria-label="닉네임 검색" placeholder="닉네임 검색" value={search}
        onChange={e => setSearch(e.target.value)} />
      <button className="primary" onClick={() => open()}>+ 등록</button>
    </div>
    <div className="blacklist-scopes" role="group" aria-label="블랙리스트 상태">
      {[true,false].map(value => <button key={String(value)} aria-pressed={active === value}
        onClick={() => setActive(value)}>{value ? "활성" : "해제"} {entries.filter(b => b.active === value).length}건</button>)}
    </div>
    {matches.length ? <div className="table-wrap"><table>
      <caption>{query ? "검색 결과" : active ? "활성 기록" : "해제 기록"} {matches.length}건</caption>
      <thead><tr>{["닉네임","기준일","분류","사유","출처","관리"].map(title => <th key={title}>{title}</th>)}</tr></thead>
      <tbody>{matches.map(b => <tr key={b.id}>
        <td data-label="닉네임">{b.name}</td><td data-label="기준일">{b.date || "기준일 미기재"}</td><td data-label="분류">{b.category || "기타"}</td>
        <td data-label="사유">{b.reason || "미기재"}</td><td data-label="출처">{b.source || "출처 미기록"}</td>
        <td><div className="blacklist-row-actions">
          <button disabled={busy} aria-haspopup="dialog" onClick={() => manage(b)}>사유 수정</button>
          <button disabled={busy} onClick={() => changeStatus(b)}>{b.active ? "해제" : "재등록"}</button>
          {canDelete && !b.active && <button className="delete-entry" disabled={busy} onClick={() => remove(b)}>완전 삭제</button>}
        </div></td>
      </tr>)}</tbody>
    </table></div> : <div><p role="status">{query ? "일치하는 닉네임이 없습니다." : "기록이 없습니다."}</p>
      {query && (opposite ? <button onClick={() => show(opposite)}>기존 기록 보기</button>
        : <button onClick={() => open(search.trim())}>‘{search.trim()}’ 등록하기</button>)}</div>}
    <dialog ref={manageDialog} aria-labelledby="blacklist-manage-title" className="blacklist-dialog">
      {selected && <form onSubmit={saveReason}>
        <h2 id="blacklist-manage-title">{selected.name} 사유 수정</h2>
        <label>등록 사유<textarea maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <div><button type="button" onClick={() => manageDialog.current?.close()}>닫기</button>
          <button className="primary" disabled={busy || reason === selected.reason}>사유 저장</button></div>
      </form>}
    </dialog>
    <dialog ref={dialog} aria-labelledby="blacklist-add-title" className="blacklist-dialog">
      <form onSubmit={add}><h2 id="blacklist-add-title">블랙리스트 등록</h2>
        <label>닉네임<input autoFocus required maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>사유 (선택)<textarea maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
        {duplicate && <p>이미 {duplicate.active ? "등록" : "해제"}된 닉네임입니다. <button type="button" onClick={() => show(duplicate)}>기존 기록 보기</button></p>}
        {error && <p role="alert">{error}</p>}
        <div><button type="button" onClick={() => dialog.current?.close()}>취소</button>
        <button className="primary" disabled={!name.trim() || !!duplicate || busy}>등록</button></div>
      </form>
    </dialog>
  </section>;
}

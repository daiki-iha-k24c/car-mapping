import { useRef, useState } from "react";
import { AREA_ORDER, PREF_TO_AREA } from "../lib/prefAreas";
import { isExcludedPrefecture } from "../lib/excludedPrefectures";
import "./PrefPicker.css";

const groups = AREA_ORDER.map(area => ({
  label: area === "九州・沖縄" ? "九州" : area,
  names: Object.keys(PREF_TO_AREA).filter(name =>
    PREF_TO_AREA[name] === area && !isExcludedPrefecture(name)
  ),
}));

export default function PrefPicker({ onPick }: { onPick: (name: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const term = query.trim();
  const results = groups.map(({ label, names }) => ({
    label,
    names: names.filter(name => name.includes(term) || label.includes(term)),
  })).filter(group => group.names.length);

  function open() {
    setQuery("");
    dialog.current?.showModal();
    if (list.current) list.current.scrollTop = 0;
  }

  return (
    <>
      <button type="button" className="pref-trigger" aria-haspopup="dialog" onClick={open}>
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M2 4h1m4 0h11M2 10h1m4 0h11M2 16h1m4 0h11"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        一覧から選ぶ
      </button>
      <dialog ref={dialog} className="pref-picker" aria-label="都道府県を選ぶ"
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}>
        <div className="pref-panel">
          <div className="pref-title">
            都道府県を選ぶ
            <button type="button" aria-label="一覧を閉じる" onClick={() => dialog.current?.close()}>×</button>
          </div>
          <input type="search" placeholder="都道府県・地方で検索（例：東京、関東）"
            aria-label="都道府県・地方で検索" value={query}
            onChange={event => {
              setQuery(event.target.value);
              if (list.current) list.current.scrollTop = 0;
            }} />
          <div className="pref-options" ref={list}>
            {results.length === 0 && <p role="status">該当する都道府県がありません。</p>}
            {results.map(({ label, names }) => (
              <section key={label}>
                <h3>{label}</h3>
                <div>
                  {names.map(name => (
                    <button key={name} type="button" onClick={() => {
                      dialog.current?.close();
                      onPick(name);
                    }}>{name}</button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}

import { useEffect, useRef } from "react";
import { stampLabels } from "../data/stampLabels";
import "./RegisterResultPopup.css";

export function RegisterResultPopup({
  name,
  svg,
  onClose,
}: {
  name: string;
  svg: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const label = stampLabels[name] ?? "JAPAN";
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="nc-result"
      aria-label="登録しました"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section>
        <small>NUMBER COLLECTION</small>
        <div className="unit">
          <div
            className="result-plate"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <svg className="mark" viewBox="0 0 160 160" aria-hidden="true">
            <defs>
              <linearGradient id="gold-registered" x2="1" y2=".7">
                <stop stop-color="#d29950" />
                <stop offset=".44" stop-color="#ffe7b4" />
                <stop offset="1" stop-color="#dfae60" />
              </linearGradient>
              <path id="arc-registered" d="M20 82a60 60 0 0 1 120 0" />
            </defs>
            <g stroke="url(#gold-registered)" fill="none">
              <circle cx="80" cy="80" r="76" strokeWidth="3" />
              <circle cx="80" cy="80" r="70" />
              <circle cx="80" cy="80" r="66" strokeDasharray="1 4" />
              <path
                d="M29 68h102M29 111h102M36 62l24-19 19 15 19-22 26 26H36m52-14 9-3 7 5 5-2M53 49l7 3 6-4"
                strokeWidth="2"
              />
            </g>
            <g fill="url(#gold-registered)" textAnchor="middle">
              <circle cx="76" cy="42" r="6" />
              <text fontFamily="Georgia" fontSize="13" letterSpacing="3">
                <textPath href="#arc-registered" startOffset="50%">
                  COLLECTED
                </textPath>
              </text>
              <text
                x="80"
                y="102"
                fontFamily="serif"
                fontWeight="bold"
                fontSize={Math.min(35, 86 / name.length)}
              >
                {name}
              </text>
              <text
                x="81"
                y="131"
                fontFamily="Georgia"
                fontSize={Math.min(15, 105 / label.length)}
                letterSpacing={label.length > 6 ? 0 : 3}
              >
                {label}
              </text>
              <path d="M28 78l2 6 6 2-6 2-2 6-2-6-6-2 6-2zm104 0 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
            </g>
          </svg>
        </div>
        <h2>Collected</h2>
        <p>登録しました</p>
        <button type="button" onClick={onClose}>
          閉じる
        </button>
      </section>
    </dialog>
  );
}

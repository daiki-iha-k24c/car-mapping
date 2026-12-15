import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PrefStatus } from "../lib/region";

const PREF_BY_CODE: Record<string, string> = {
  "01": "北海道", "02": "青森県", "03": "岩手県", "04": "宮城県", "05": "秋田県", "06": "山形県", "07": "福島県",
  "08": "茨城県", "09": "栃木県", "10": "群馬県", "11": "埼玉県", "12": "千葉県", "13": "東京都", "14": "神奈川県",
  "15": "新潟県", "16": "富山県", "17": "石川県", "18": "福井県", "19": "山梨県", "20": "長野県", "21": "岐阜県",
  "22": "静岡県", "23": "愛知県", "24": "三重県", "25": "滋賀県", "26": "京都府", "27": "大阪府", "28": "兵庫県",
  "29": "奈良県", "30": "和歌山県", "31": "鳥取県", "32": "島根県", "33": "岡山県", "34": "広島県", "35": "山口県",
  "36": "徳島県", "37": "香川県", "38": "愛媛県", "39": "高知県", "40": "福岡県", "41": "佐賀県", "42": "長崎県",
  "43": "熊本県", "44": "大分県", "45": "宮崎県", "46": "鹿児島県",
};

// Square SVG views and label anchors in map-mobile.svg's 1000 × 1000 coordinates.
// Kanto focuses on the mainland so Tokyo's islands don't shrink the touch targets.
type MapArea = { name: string; pin: [number, number]; outside: [number, number]; view: [number, number, number]; labels: [number, number, number][] }
const areas: MapArea[] = [
  { name: "北海道", pin: [285,269], outside: [145,98], view: [25,-77,645], labels: [[1,285,269]] },
  { name: "東北", pin: [882,225], outside: [675,198], view: [625,-16,470], labels: [[2,903,67],[3,955,175],[4,926,286],[5,869,169],[6,855,279],[7,881,380]] },
  { name: "関東", pin: [854,508], outside: [889,699], view: [719,390,232], labels: [[8,894,473],[9,846,444],[10,787,462],[11,815,503],[12,887,545],[13,825,532],[14,817,562]] },
  { name: "中部", pin: [673,473], outside: [500,411], view: [490,258,400], labels: [[15,768,371],[16,662,452],[17,622,405],[18,596,519],[19,765,547],[20,709,490],[21,640,541],[22,731,601],[23,661,602]] },
  { name: "近畿", pin: [534,626], outside: [625,823], view: [414,510,250], labels: [[24,608,637],[25,579,578],[26,524,572],[27,523,625],[28,479,587],[29,559,661],[30,526,704]] },
  { name: "中国", pin: [313,578], outside: [254,485], view: [163,430,312], labels: [[31,407,566],[32,309,556],[33,406,609],[34,329,621],[35,241,654]] },
  { name: "四国", pin: [374,756], outside: [460,852], view: [246,597,244], labels: [[36,437,692],[37,417,664],[38,333,708],[39,370,750]] },
  { name: "九州", pin: [145,807], outside: [283,929], view: [-70,581,432], labels: [[40,166,716],[41,117,757],[42,35,796],[43,163,803],[44,226,750],[45,216,865],[46,127,899]] },
];

const prefName = (code: number) => PREF_BY_CODE[String(code).padStart(2, "0")];
const anchor = (x: number, y: number, [left, top, size]: readonly number[]) => ({
  left: ((x - left) / size) * 100 + "%",
  top: ((y - top) / size) * 100 + "%",
});

const modes = [
  { id: "text", label: "文字" },
  { id: "badge", label: "小札" },
  { id: "guide", label: "引き出し" },
  { id: "number", label: "番号" },
] as const;
type Mode = typeof modes[number]["id"];

export default function JapanMap({
  prefStatusMap,
  onPickPrefecture,
}: {
  prefStatusMap: Record<string, { status: PrefStatus; done: number; total: number }>;
  onPickPrefecture?: (prefName: string) => void;
}) {
  const [mode, setMode] = useState<Mode>("text");
  const [area, setArea] = useState<MapArea | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [svgText, setSvgText] = useState<string>("");

  useEffect(() => {
    (async () => {
      const res = await fetch("/map-mobile.svg", { cache: "no-cache" });
      const text = await res.text();
      setSvgText(text);
    })();
  }, []);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const svg = root.querySelector("svg");
    if (!svg) return;
    const [left, top, size] = area?.view ?? [0, 0, 1000];
    svg.setAttribute("viewBox", [left, top, size, size].join(" "));
    svg.querySelectorAll<SVGElement>(".boundary-line, .area-borders").forEach(el => {
      el.style.display = area ? "none" : "";
    });
    const els = root.querySelectorAll<SVGElement>(".prefecture");
    els.forEach((el) => {
      const codeRaw = (el as any).dataset?.code as string | undefined;
      if (!codeRaw) return;

      const code = codeRaw.padStart(2, "0");
      const prefName = PREF_BY_CODE[code];
      const region = areas.find(item => item.labels.some(([id]) => id === Number(code)));
      el.style.display = area && region !== area ? "none" : "";
      if (!prefName || !region) return;

      const prog = prefStatusMap[prefName];
      const status: PrefStatus = prog?.status ?? "none";

      el.dataset.status = status;
      if (!onPickPrefecture) return;
      el.style.cursor = "pointer";

      el.onclick = () => area ? onPickPrefecture(prefName) : setArea(region);
      el.onmouseenter = () => (el.style.opacity = "0.85");
      el.onmouseleave = () => (el.style.opacity = "1");
    });
  }, [prefStatusMap, svgText, onPickPrefecture, area]);

  return (
    <div className="nc-map" data-mode={area || !onPickPrefecture ? undefined : mode}>
      {onPickPrefecture && (
        <div className="map-step">
          <strong aria-live="polite">{area ? area.name + " · 都道府県を選択" : "地方をタップして拡大"}</strong>

          {area && <button type="button" onClick={() => setArea(null)}>← 全国に戻る</button>}
        </div>
      )}
      {onPickPrefecture && !area && (
        <div className="map-modes" role="group" aria-label="地方名の表示方法">
          {modes.map(({ id, label }, i) => (
            <button type="button" key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
              {String.fromCharCode(65+i)} {label}
            </button>
          ))}
        </div>
      )}
      <div className="map-stage">
        <div className="nc-map__graphic" ref={containerRef} dangerouslySetInnerHTML={{ __html: svgText }} />
        {onPickPrefecture && !area && mode === "guide" && (
          <svg className="map-guides" viewBox="0 0 1000 1000" aria-hidden="true">
            {areas.map(({ name, outside, pin }) => (
              <g key={name}>
                <line x1={outside[0]} y1={outside[1]} x2={pin[0]} y2={pin[1]} />
                <circle cx={pin[0]} cy={pin[1]} r="7" />
              </g>
            ))}
          </svg>
        )}
        {onPickPrefecture && (area ? area.labels.map(([code, x, y]) => (
          <button type="button" key={code} className="map-pin map-pref"
            style={anchor(x, y, area.view)} aria-label={prefName(code)}
            onClick={() => onPickPrefecture(prefName(code))}>
            {code === 1 ? "北海道" : prefName(code).slice(0, -1)}
          </button>
        )) : areas.map(({ name, pin, outside }, i) => {
          const [x, y] = mode === "guide" ? outside : pin;
          return (
            <button type="button" key={name} className="map-pin area-pin"
              aria-label={name} style={anchor(x, y, [0,0,1000])}
              onClick={() => setArea(areas[i])}>
              {mode === "number" ? i + 1 : name}
            </button>
          );
        }))}
      </div>
      {onPickPrefecture && !area && mode === "number" && (
        <div className="map-index">
          {areas.map((item, i) => (
            <button key={item.name} type="button" onClick={() => setArea(item)}>
              <b>{i+1}</b>{item.name}
            </button>
          ))}
        </div>
      )}
      <ul className="nc-map__legend" aria-label="収集状況の凡例">
        <li data-status="none">未登録</li>
        <li data-status="partial">収集中</li>
        <li data-status="complete">コンプリート</li>
      </ul>
    </div>
  );
}

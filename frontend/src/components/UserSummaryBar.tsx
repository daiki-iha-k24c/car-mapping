import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { useUser } from "../context/UserContext";
import type { Region } from "../lib/region";
import { getMyTotalPointsCloud } from "../storage/platesCloud";


type Props = {
  mapAction: React.ReactNode;
  regions: Array<Region & { reading?: string }>; // 全地域（分母）
  refreshKey?: number; // ✅ 追加
};

export default function UserSummaryBar({ regions, refreshKey = 0, mapAction }: Props) {
  const { userId } = useUser();

  const totalRegions = regions.length;

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [completedRegions, setCompletedRegions] = useState(0);
  const [totalPlates, setTotalPlates] = useState(0);

  const [totalPoints, setTotalPoints] = useState<number>(0);
  const [pointsLoading, setPointsLoading] = useState(false);


  useEffect(() => {
    if (!userId) return;

    let alive = true;

    (async () => {
      setLoading(true);
      setErr(null);

      try {
        // ✅ 1) 達成地域数（completed=true の region_records 件数）
        const { count: regionDoneCount, error: rrErr } = await supabase
          .from("region_records")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("completed", true);

        if (rrErr) throw rrErr;

        // ✅ 2) 総登録プレート数（plates 件数）
        const { count: plateCount, error: pErr } = await supabase
          .from("plates")
          .select("*", { count: "exact", head: true })
          .eq("user_id", userId);

        if (pErr) throw pErr;

        if (!alive) return;
        setCompletedRegions(regionDoneCount ?? 0);
        setTotalPlates(plateCount ?? 0);
      } catch (e: any) {
        if (!alive) return;
        setErr(String(e?.message ?? e));
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [userId, refreshKey]);

  useEffect(() => {
    if (!userId) return;

    (async () => {
      setPointsLoading(true);
      try {
        const pts = await getMyTotalPointsCloud(userId);
        setTotalPoints(pts);
      } finally {
        setPointsLoading(false);
      }
    })();
  }, [userId, refreshKey]);


  const pct = useMemo(() => {
    if (!totalRegions) return 0;
    return Math.round((completedRegions / totalRegions) * 100);
  }, [completedRegions, totalRegions]);

  if (!userId) return null;

  const remaining = Math.max(0, totalRegions - completedRegions);
  const ready = !loading && !err;

  return (
    <>
      <section className="nc-plate" aria-label="収集状況" aria-busy={loading}>
        {loading ? (
          <span>読み込み中…</span>
        ) : err ? (
          <div className="summaryError" role="alert">サマリー取得に失敗：{err}</div>
        ) : (
          <>
            <h2>全国　地域コレクション</h2>
            <div className="nc-plate__count">
              <strong>{completedRegions}</strong> / {totalRegions} 地域
            </div>
            <div className="nc-plate__track" aria-hidden="true">
              <div style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
            <div className="nc-plate__metrics">
              <span>達成率 {pct}%</span>
              <span>{totalPlates} 枚　·　{pointsLoading ? "…" : totalPoints} pt</span>
            </div>
          </>
        )}
      </section>
      <div className="nc-map-heading">
        <h2>全国マップ</h2>
        {ready && <span>残り {remaining} 地域</span>}
        {mapAction}
      </div>
    </>
  );
}

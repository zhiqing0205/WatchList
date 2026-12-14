import { and, eq, sql } from "drizzle-orm";
import { db, ensureMigrated } from "@/db";
import { mediaItems as m, tvProgress as tv } from "@/db/schema";
import { autoWatch, broadcast, monitorKey, readMonitor, releaseHints } from "./airing";
import { getSources, searchSource } from "./monitor-sources";
import { getMediaDetails } from "./tmdb";
import { writeSystemLog } from "./activity";

async function query(id?: number) {
  await ensureMigrated();
  return db
    .select({
      id: m.id,
      tmdbId: m.tmdbId,
      title: m.title,
      original: m.originalTitle,
      poster: m.posterPath,
      status: m.status,
      raw: m.watchMonitor,
      current: tv.currentSeason,
      episode: tv.currentEpisode,
      total: tv.totalSeasons,
    })
    .from(m)
    .innerJoin(tv, eq(tv.mediaItemId, m.id))
    .where(and(eq(m.mediaType, "tv"), id ? eq(m.id, id) : undefined))
    .orderBy(m.id);
}
type Series = Awaited<ReturnType<typeof query>>[number];
function present(row: Series) {
  const state = readMonitor(row.raw);
  const enabled = state.enabled ?? autoWatch(row.status);
  const unread =
    !!state.checked &&
    state.read !== monitorKey(state) &&
    !!(
      state.last ||
      state.state === "已完结" ||
      state.state === "已取消" ||
      state.mteam?.count ||
      state.pansou?.count
    );
  const behind =
    !!state.last &&
    (state.last.season > (row.current || 1) ||
      (state.last.season === (row.current || 1) && state.last.number > (row.episode || 0)));
  return {
    id: row.id,
    title: row.title,
    poster: row.poster,
    status: row.status,
    current: row.current,
    episode: row.episode,
    enabled,
    state,
    unread,
    behind,
  };
}
export type MonitorRow = ReturnType<typeof present>;
export async function monitorList() {
  return (await query()).map(present);
}

export async function monitorItem(
  id: number,
  action: "check" | "read" | "enable" | "disable",
  config?: Awaited<ReturnType<typeof getSources>>,
) {
  const [row] = await query(id);
  if (!row) return null;
  const state = readMonitor(row.raw);
  const previous = monitorKey(state);
  if (action === "read") state.read = previous;
  else if (action === "check") {
    const sources = config ?? (await getSources());
    const details = await getMediaDetails("tv", row.tmdbId, { credits: false, fresh: true }).catch(() => null);
    state.errors = [];
    if (!details || details.id !== row.tmdbId) state.errors.push("TMDB");
    else Object.assign(state, broadcast(details, new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)));
    const season = state.last?.season || state.next?.season || row.current || 1;
    if (season !== state.season) {
      state.mteam = null;
      state.pansou = null;
    }
    state.season = season;
    const info = details?.seasons?.find((s) => s.season_number === season);
    await Promise.all(
      (["mteam", "pansou"] as const).map(async (source) => {
        try {
          const lines = await searchSource(source, sources, row.title);
          state[source] = lines
            ? releaseHints(
                lines,
                row.title,
                row.original,
                season,
                (details?.number_of_seasons || row.total || 1) > 1,
                info?.episode_count || 0,
                info?.air_date?.slice(0, 4) || "",
              )
            : null;
        } catch {
          state.errors.push(source === "mteam" ? "M-Team" : "PanSou");
        }
      }),
    );
    state.checked = new Date().toISOString();
    // Preserve a subscription even if the existing metadata job transitions
    // the show from airing to planned after the series finale.
    if (state.enabled === undefined && autoWatch(row.status)) state.enabled = true;
  } else state.enabled = action === "enable";
  const raw = JSON.stringify(state);
  const [written] = await db
    .update(m)
    .set({ watchMonitor: raw })
    .where(and(eq(m.id, id), eq(m.tmdbId, row.tmdbId), sql`${m.watchMonitor} IS ${row.raw}`))
    .returning({ id: m.id });
  if (!written) return null;
  const result = present({ ...row, raw });
  if (action === "check" && previous !== monitorKey(state) && result.unread) {
    await writeSystemLog(
      "info",
      "series_update",
      "「" +
        row.title +
        "」" +
        (state.state || "发现更新") +
        (state.last ? " · S" + state.last.season + "E" + state.last.number : ""),
      { id },
    );
  }
  return result;
}

export async function monitorDue(deadline: number) {
  const rows = (await monitorList())
    .filter((row) => row.enabled)
    .sort((a, b) => (a.state.checked || "").localeCompare(b.state.checked || ""));
  const sources = await getSources();
  let checked = 0,
    failed = 0;
  for (const row of rows) {
    if (Date.now() + 18000 >= deadline) break;
    const item = await monitorItem(row.id, "check", sources);
    checked++;
    if (!item || item.state.errors.length) failed++;
    if (sources.url || sources.mteam) await new Promise((r) => setTimeout(r, 1200));
  }
  if (failed)
    await writeSystemLog("warn", "monitor_check", "追剧监控中有 " + failed + " 部来源暂不可用，已保留上次结果");
  return { checked, failed, pending: rows.length - checked };
}

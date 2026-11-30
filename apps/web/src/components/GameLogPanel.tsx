import { useMemo, useState } from 'react';
import type { GameEventLog, PublicPlayerView } from '@cbg/schema';
import { ScrollText, X, Maximize2 } from 'lucide-react';

interface GameLogPanelProps {
  logs: GameEventLog[];
  players: PublicPlayerView[];
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function GameLogPanel({ logs, players }: GameLogPanelProps) {
  const [openDetail, setOpenDetail] = useState(false);
  const [selectedRound, setSelectedRound] = useState<number | 'all'>('all');
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const recent = logs.slice(-5).reverse();

  const { roundsDesc, groupedByRound } = useMemo(() => {
    const groups = new Map<number, GameEventLog[]>();
    for (const log of logs) {
      const r = log.round ?? 1;
      const arr = groups.get(r) ?? [];
      arr.push(log);
      groups.set(r, arr);
    }
    const rounds = Array.from(groups.keys()).sort((a, b) => b - a);
    for (const r of rounds) {
      groups.set(r, [...(groups.get(r) ?? [])].reverse());
    }
    return { roundsDesc: rounds, groupedByRound: groups };
  }, [logs]);

  const visibleRounds =
    selectedRound === 'all' ? roundsDesc : roundsDesc.filter((r) => r === selectedRound);

  return (
    <>
      {/* Desktop / Tablet Right-Corner Panel */}
      <aside className="hidden lg:flex flex-col w-72 shrink-0 rounded-3xl border border-white/15 bg-black/45 backdrop-blur p-4 gap-3 self-stretch max-h-[420px]">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
            <ScrollText className="w-4 h-4 text-amber-400" />
            Nhật ký lượt bài
          </div>
          <button
            type="button"
            onClick={() => setOpenDetail(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 transition"
          >
            <Maximize2 className="w-3 h-3" /> Theo vòng ({roundsDesc.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {recent.map((log, i) => {
            const actor = log.actorId ? playerMap.get(log.actorId) : undefined;
            const roundNum = log.round ?? 1;
            return (
              <div
                key={log.id}
                className={[
                  'rounded-xl border px-3 py-2 text-xs leading-relaxed',
                  i === 0
                    ? 'border-amber-400/40 bg-amber-500/10 text-white font-medium'
                    : 'border-white/5 bg-white/5 text-slate-300',
                ].join(' ')}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5 gap-1">
                  <span className="truncate">
                    <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] font-bold text-amber-300 mr-1">
                      V{roundNum}
                    </span>
                    {actor ? `${actor.avatar} ${actor.name}` : 'Hệ thống'}
                  </span>
                  <span className="font-mono shrink-0">{formatTime(log.timestamp)}</span>
                </div>
                <div>{log.message}</div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Mobile / Compact Right-Corner Button + Latest Line */}
      <div className="lg:hidden w-full flex justify-end">
        <button
          type="button"
          onClick={() => setOpenDetail(true)}
          className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-black/50 hover:bg-black/70 px-3.5 py-2 text-xs text-slate-200 max-w-full shadow-lg min-h-[40px]"
        >
          <ScrollText className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate max-w-[210px]">
            {logs[logs.length - 1]?.message ?? 'Chưa có lượt nào'}
          </span>
          <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 shrink-0">
            Theo vòng
          </span>
        </button>
      </div>

      {/* Full Log Detail Modal Grouped by Round */}
      {openDetail && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setOpenDetail(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-3xl border border-white/15 bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-base text-white">
                <ScrollText className="w-5 h-5 text-amber-400" />
                Nhật ký theo vòng ({logs.length} lượt)
              </div>
              <button
                type="button"
                onClick={() => setOpenDetail(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Round Filter Pills */}
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto bg-black/20">
              <button
                type="button"
                onClick={() => setSelectedRound('all')}
                className={[
                  'rounded-full px-3 py-1 text-xs font-bold shrink-0 transition',
                  selectedRound === 'all'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20',
                ].join(' ')}
              >
                Tất cả ({roundsDesc.length} vòng)
              </button>
              {roundsDesc.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRound(r)}
                  className={[
                    'rounded-full px-3 py-1 text-xs font-bold shrink-0 transition',
                    selectedRound === r
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20',
                  ].join(' ')}
                >
                  Vòng {r}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {visibleRounds.map((r) => {
                const items = groupedByRound.get(r) ?? [];
                return (
                  <section key={r} className="space-y-2">
                    <div className="flex items-center justify-between sticky top-0 bg-slate-900/95 py-1 z-10">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-extrabold text-amber-300">
                        Vòng {r}
                      </span>
                      <span className="text-[11px] text-slate-400">{items.length} sự kiện</span>
                    </div>

                    <div className="space-y-2 pl-2 border-l-2 border-white/10">
                      {items.map((log) => {
                        const actor = log.actorId ? playerMap.get(log.actorId) : undefined;
                        const target = log.targetId ? playerMap.get(log.targetId) : undefined;
                        return (
                          <div
                            key={log.id}
                            className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm space-y-1"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-400">
                              <span className="font-semibold text-slate-200">
                                {actor ? `${actor.avatar} ${actor.name}` : '⚙️ Hệ thống'}
                                {target ? ` → ${target.avatar} ${target.name}` : ''}
                              </span>
                              <span className="font-mono">{formatTime(log.timestamp)}</span>
                            </div>
                            <div className="text-slate-100">{log.message}</div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

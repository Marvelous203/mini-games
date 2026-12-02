import { useState } from 'react';
import {
  AVATAR_OPTIONS,
  type ContentBundle,
  type RoomConfig,
} from '@cbg/schema';
import { Bomb, Crown, Gamepad2, Settings, Sparkles, Users } from 'lucide-react';
import { apiUrl } from '../utils/api';

interface LobbyPageProps {
  bundle: ContentBundle;
  playerName: string;
  playerAvatar: string;
  onChangeIdentity: (name: string, avatar: string) => void;
  onJoinRoom: (code: string, asSpectator?: boolean) => void;
  onOpenAdmin: () => void;
  initialRoomCode?: string;
}

export function LobbyPage({
  bundle,
  playerName,
  playerAvatar,
  onChangeIdentity,
  onJoinRoom,
  onOpenAdmin,
  initialRoomCode = '',
}: LobbyPageProps) {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaultRule = bundle.ruleSets[0];
  const [config, setConfig] = useState<RoomConfig>({
    maxPlayers: 4,
    gameMode: 'ffa',
    themeId: bundle.themes[0]?.id ?? 'cho-tet',
    ruleSetId: defaultRule?.id ?? 'classic',
    deckId: bundle.decks[0]?.id ?? 'standard-deck',
    twists: {
      time_bomb: false,
      round_event: false,
      ghost_trap: false,
      secret_roles: true,
      diverse_bombs: false,
    },
    turnSeconds: defaultRule?.defaultTurnSeconds ?? 30,
    counterSeconds: defaultRule?.defaultCounterSeconds ?? 3,
    allowSpectators: true,
    fillWithBots: true,
  });

  const selectedRule = bundle.ruleSets.find((r) => r.id === config.ruleSetId) ?? defaultRule;
  const selectedTheme = bundle.themes.find((t) => t.id === config.themeId) ?? bundle.themes[0];

  async function handleCreateRoom() {
    if (!playerName.trim()) {
      setError('Vui lòng nhập tên của bạn trước khi tạo phòng.');
      return;
    }
    setError(null);
    setCreating(true);
    try {
      const res = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = (await res.json()) as { code?: string; error?: string };
      if (!res.ok || !data.code) {
        setError(data.error ?? 'Không thể tạo phòng.');
        return;
      }
      onJoinRoom(data.code, false);
    } catch {
      setError('Không kết nối được tới server.');
    } finally {
      setCreating(false);
    }
  }

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!playerName.trim()) {
      setError('Vui lòng nhập tên của bạn trước khi vào phòng.');
      return;
    }
    const clean = joinCode.trim().toUpperCase();
    if (!clean) {
      setError('Vui lòng nhập mã phòng.');
      return;
    }
    setError(null);
    onJoinRoom(clean, false);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-500/20">
              <Bomb className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-display font-bold text-lg leading-none tracking-tight text-white">
                CÁI ĐÙNGG!
              </div>
              <div className="text-xs text-slate-400">Nền tảng Mini-Game Nhiều Người Chơi</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition min-h-[44px]"
          >
            <Settings className="w-4 h-4" />
            Quản trị (Admin)
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* Platform Game Selector Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 rounded-2xl border border-rose-500/40 bg-gradient-to-br from-rose-950/60 via-slate-900 to-amber-950/40 p-5 flex items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/40 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                <Sparkles className="w-3 h-3" /> GAME ĐẦU TIÊN • ĐANG MỞ
              </span>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
                CÁI ĐÙNGG! — Bốc Bài, Né Bom
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                2–6 người chơi • Phản đòn gay cấn • Ván nhanh 5–10 phút
              </p>
            </div>
            <div className="text-5xl sm:text-6xl select-none shrink-0">💣</div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 flex flex-col justify-center opacity-75">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Gamepad2 className="w-4 h-4" /> Sắp ra mắt
            </div>
            <div className="mt-1 font-display font-bold text-slate-200">Mini-Game #2</div>
            <p className="mt-1 text-xs text-slate-400">
              Dùng chung sảnh, phòng chơi & danh tính người chơi.
            </p>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Identity + Join */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <span>{playerAvatar}</span> Danh tính của bạn
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Tên hiển thị (không cần đăng nhập)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => onChangeIdentity(e.target.value, playerAvatar)}
                  placeholder="Ví dụ: Tí Nổ, Mèo Béo..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Chọn Avatar
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {AVATAR_OPTIONS.map((av) => (
                    <button
                      key={av}
                      type="button"
                      onClick={() => onChangeIdentity(playerName, av)}
                      className={[
                        'h-11 rounded-xl text-xl flex items-center justify-center border transition',
                        playerAvatar === av
                          ? 'border-rose-500 bg-rose-500/20 scale-105'
                          : 'border-slate-800 bg-slate-950 hover:border-slate-600',
                      ].join(' ')}
                    >
                      {av}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" /> Vào phòng bằng mã
              </h2>
              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="NHẬP MÃ (VD: AB12CD)"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none min-h-[44px]"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 text-sm transition min-h-[44px]"
                >
                  Vào phòng
                </button>
              </form>
            </section>
          </div>

          {/* Right Column: Create Room */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-rose-400" /> Tạo phòng mới
              </h2>
              <span className="text-xs text-slate-400">
                Phiên bản nội dung v{bundle.version}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Số người chơi tối đa
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, maxPlayers: n }))}
                      className={[
                        'min-h-[44px] rounded-xl font-bold text-sm border transition',
                        config.maxPlayers === n
                          ? 'border-rose-500 bg-rose-500 text-white'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500',
                      ].join(' ')}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Chủ đề bài
                </label>
                <select
                  value={config.themeId}
                  onChange={(e) => setConfig((c) => ({ ...c, themeId: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white min-h-[44px]"
                >
                  {bundle.themes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                {selectedTheme && (
                  <p className="mt-1 text-[11px] text-slate-400">{selectedTheme.description}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Bộ luật (Preset)
                </label>
                <select
                  value={config.ruleSetId}
                  onChange={(e) => {
                    const rule = bundle.ruleSets.find((r) => r.id === e.target.value);
                    setConfig((c) => ({
                      ...c,
                      ruleSetId: e.target.value,
                      turnSeconds: rule?.defaultTurnSeconds ?? c.turnSeconds,
                      counterSeconds: rule?.defaultCounterSeconds ?? c.counterSeconds,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white min-h-[44px]"
                >
                  {bundle.ruleSets.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {selectedRule && (
                  <p className="mt-1 text-[11px] text-slate-400">{selectedRule.description}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Thời gian lượt
                  </label>
                  <select
                    value={config.turnSeconds}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, turnSeconds: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2.5 text-sm text-white min-h-[44px]"
                  >
                    {(selectedRule?.roomLimits.allowedTurnSeconds ?? [15, 30, 60, 0]).map((sec) => (
                      <option key={sec} value={sec}>
                        {sec === 0 ? 'Không giới hạn' : `${sec} giây`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Cửa sổ phản đòn
                  </label>
                  <select
                    value={config.counterSeconds}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, counterSeconds: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2.5 text-sm text-white min-h-[44px]"
                  >
                    {(selectedRule?.roomLimits.allowedCounterSeconds ?? [0, 2, 3, 4, 5]).map(
                      (sec) => (
                        <option key={sec} value={sec}>
                          {sec === 0 ? 'Tắt' : `${sec} giây`}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>
            </div>

            {/* Game Mode */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                Chế độ chơi
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, gameMode: 'ffa' }))}
                  className={[
                    'min-h-[44px] rounded-xl font-bold text-xs sm:text-sm border px-3 transition',
                    config.gameMode === 'ffa'
                      ? 'border-rose-500 bg-rose-500/20 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300',
                  ].join(' ')}
                >
                  ⚔️ Tự do (Ai sống cuối thắng)
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, gameMode: 'team' }))}
                  className={[
                    'min-h-[44px] rounded-xl font-bold text-xs sm:text-sm border px-3 transition',
                    config.gameMode === 'team'
                      ? 'border-sky-500 bg-sky-500/20 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300',
                  ].join(' ')}
                >
                  🤝 2 Đội (Đội nào nổ cả đội thua)
                </button>
              </div>
            </div>

            {/* Twists & toggles */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-400">Twist & Tùy chọn phòng</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { key: 'secret_roles' as const, label: '🎭 Vai bí mật (Bluff & Kỹ năng ngầm)' },
                  { key: 'diverse_bombs' as const, label: '🥔 Bom đa dạng (Chuyền tay + Bom giả)' },
                  { key: 'time_bomb' as const, label: '⏳ Bom hẹn giờ (2 lượt)' },
                  { key: 'round_event' as const, label: '🌀 Sự kiện mỗi vòng' },
                  { key: 'ghost_trap' as const, label: '👻 Hồn ma quấy phá' },
                ].map((tw) => (
                  <label
                    key={tw.key}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm cursor-pointer min-h-[44px]"
                  >
                    <span>{tw.label}</span>
                    <input
                      type="checkbox"
                      checked={config.twists[tw.key]}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          twists: { ...c.twists, [tw.key]: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-rose-500"
                    />
                  </label>
                ))}

                <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-sm cursor-pointer min-h-[44px]">
                  <span>🤖 Bot lấp chỗ trống</span>
                  <input
                    type="checkbox"
                    checked={config.fillWithBots}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, fillWithBots: e.target.checked }))
                    }
                    className="w-4 h-4 accent-rose-500"
                  />
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={creating}
              onClick={handleCreateRoom}
              className="w-full rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white font-display font-bold text-base py-3.5 shadow-lg shadow-rose-600/25 transition disabled:opacity-50 min-h-[48px]"
            >
              {creating ? 'Đang tạo phòng...' : 'Tạo phòng CÁI ĐÙNGG! 🚀'}
            </button>
          </section>
        </div>
      </main>
    </div>
  );
}

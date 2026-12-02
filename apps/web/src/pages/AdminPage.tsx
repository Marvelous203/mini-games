import { useState } from 'react';
import type { ContentBundle } from '@cbg/schema';
import {
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  History,
  Layers,
  Palette,
  PlayCircle,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CardView } from '../components/CardView';
import { apiUrl } from '../utils/api';

interface AdminPageProps {
  onBack: () => void;
  onPublished: (bundle: ContentBundle) => void;
}

interface SimulationSummary {
  gamesRun: number;
  completedGames: number;
  averageRounds: number;
  winsBySeat: Record<number, number>;
}

export function AdminPage({ onBack, onPublished }: AdminPageProps) {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('cbg_admin_token') ?? '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [draft, setDraft] = useState<ContentBundle | null>(null);
  const [published, setPublished] = useState<ContentBundle | null>(null);
  const [history, setHistory] = useState<ContentBundle[]>([]);
  const [tab, setTab] = useState<'cards' | 'themes' | 'decks' | 'rules' | 'publish'>('cards');
  const [previewThemeId, setPreviewThemeId] = useState<string>('cho-tet');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulationSummary | null>(null);

  async function loadContent(tok: string) {
    const res = await fetch(apiUrl('/api/admin/content'), {
      headers: { 'x-admin-token': tok },
    });
    if (res.status === 401) {
      sessionStorage.removeItem('cbg_admin_token');
      setToken('');
      return;
    }
    const data = await res.json();
    setDraft(data.draft);
    setPublished(data.published);
    setHistory(data.history ?? []);
    if (data.draft?.themes?.[0]) {
      setPreviewThemeId(data.draft.themes[0].id);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const res = await fetch(apiUrl('/api/admin/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      setLoginError(data.error ?? 'Đăng nhập thất bại.');
      return;
    }
    sessionStorage.setItem('cbg_admin_token', data.token);
    setToken(data.token);
    await loadContent(data.token);
  }

  if (token && !draft) {
    void loadContent(token);
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-6 space-y-5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" /> Về Sảnh
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Quản trị CÁI ĐÙNGG!</h1>
            <p className="text-xs text-slate-400 mt-1">
              Mật khẩu mặc định (dev): <code className="text-amber-300">admin123</code>
            </p>
          </div>
          {loginError && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
              {loginError}
            </div>
          )}
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu Admin"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white min-h-[44px]"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-3 font-bold text-sm min-h-[44px]"
            >
              Đăng nhập
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Đang tải dữ liệu quản trị...
      </div>
    );
  }

  const previewTheme = draft.themes.find((t) => t.id === previewThemeId) ?? draft.themes[0];

  async function saveDraft() {
    setErrors([]);
    setStatusMsg(null);
    const res = await fetch(apiUrl('/api/admin/content/draft'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': token,
      },
      body: JSON.stringify(draft),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrors(data.errors ?? [data.error ?? 'Lỗi lưu nháp']);
      return;
    }
    setDraft(data.draft);
    setStatusMsg('✅ Đã lưu bản nháp thành công!');
  }

  async function publishDraft() {
    setErrors([]);
    setStatusMsg(null);
    const res = await fetch(apiUrl('/api/admin/content/publish'), {
      method: 'POST',
      headers: { 'x-admin-token': token },
    });
    const data = await res.json();
    if (!res.ok) {
      setErrors(data.errors ?? [data.error ?? 'Không thể xuất bản']);
      return;
    }
    setPublished(data.published);
    onPublished(data.published);
    await loadContent(token);
    setStatusMsg(`🚀 Đã xuất bản phiên bản v${data.published.version}!`);
  }

  async function runSimulation() {
    setSimResult(null);
    const res = await fetch(apiUrl('/api/admin/simulate'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-token': token,
      },
      body: JSON.stringify({
        bundle: draft,
        count: 100,
        config: {
          maxPlayers: 4,
          gameMode: 'ffa',
          themeId: draft!.themes[0].id,
          ruleSetId: draft!.ruleSets[0].id,
          deckId: draft!.decks[0].id,
          twists: {
            time_bomb: false,
            round_event: false,
            ghost_trap: false,
            secret_roles: false,
            diverse_bombs: false,
          },
          turnSeconds: 30,
          counterSeconds: 3,
          allowSpectators: true,
          fillWithBots: true,
        },
      }),
    });
    const data = await res.json();
    if (res.ok) setSimResult(data);
  }

  async function rollback(ver: number) {
    const res = await fetch(apiUrl(`/api/admin/content/rollback/${ver}`), {
      method: 'POST',
      headers: { 'x-admin-token': token },
    });
    if (res.ok) {
      const data = await res.json();
      onPublished(data.published);
      await loadContent(token);
      setStatusMsg(`⏪ Đã quay lại nội dung từ v${ver} (xuất bản thành v${data.published.version}).`);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-12">
      <header className="border-b border-slate-800 bg-slate-900/90 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-800 flex items-center gap-1.5 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" /> Sảnh
            </button>
            <div>
              <div className="font-display font-bold text-base text-white">
                Admin Studio — CÁI ĐÙNGG!
              </div>
              <div className="text-[11px] text-slate-400">
                Đang xuất bản: v{published?.version ?? 1}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveDraft}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold min-h-[40px]"
            >
              <Save className="w-4 h-4" /> Lưu nháp
            </button>
            <button
              type="button"
              onClick={publishDraft}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white min-h-[40px]"
            >
              <CheckCircle2 className="w-4 h-4" /> Xuất bản
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        {statusMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-2.5 text-sm text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errors.length > 0 && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200 space-y-1">
            {errors.map((e, i) => (
              <div key={i}>• {e}</div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'cards' as const, label: 'Thẻ bài & Xem trước', icon: Sparkles },
            { id: 'themes' as const, label: 'Chủ đề', icon: Palette },
            { id: 'decks' as const, label: 'Bộ bài (2–6 người)', icon: Layers },
            { id: 'rules' as const, label: 'Bộ luật', icon: ShieldCheck },
            { id: 'publish' as const, label: 'Chơi thử Bot & Lịch sử', icon: FlaskConical },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={[
                  'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold border transition shrink-0 min-h-[44px]',
                  tab === t.id
                    ? 'border-rose-500 bg-rose-500/20 text-white'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white',
                ].join(' ')}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {/* CARDS TAB */}
        {tab === 'cards' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">Danh sách thẻ bài ({draft.cards.length})</h2>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Xem trước theo chủ đề:</span>
                <select
                  value={previewThemeId}
                  onChange={(e) => setPreviewThemeId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                >
                  {draft.themes.map((th) => (
                    <option key={th.id} value={th.id}>
                      {th.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {draft.cards.map((card, idx) => (
                <div
                  key={card.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 flex gap-4 items-center"
                >
                  <CardView card={card} theme={previewTheme} compact disabled />
                  <div className="flex-1 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-400">id: {card.id}</span>
                      <span className="text-xs rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {card.type}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={card.name}
                      onChange={(e) => {
                        const cards = [...draft.cards];
                        cards[idx] = { ...card, name: e.target.value };
                        setDraft({ ...draft, cards });
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-bold text-white"
                    />
                    <textarea
                      rows={2}
                      value={card.description}
                      onChange={(e) => {
                        const cards = [...draft.cards];
                        cards[idx] = { ...card, description: e.target.value };
                        setDraft({ ...draft, cards });
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* THEMES TAB */}
        {tab === 'themes' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.themes.map((th, idx) => (
              <div key={th.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
                <div className="font-mono text-xs text-slate-400">id: {th.id}</div>
                <input
                  type="text"
                  value={th.name}
                  onChange={(e) => {
                    const themes = [...draft.themes];
                    themes[idx] = { ...th, name: e.target.value };
                    setDraft({ ...draft, themes });
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold"
                />
                <input
                  type="text"
                  value={th.description}
                  onChange={(e) => {
                    const themes = [...draft.themes];
                    themes[idx] = { ...th, description: e.target.value };
                    setDraft({ ...draft, themes });
                  }}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300"
                />
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(['primary', 'background', 'accent'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800">
                      <input
                        type="color"
                        value={th.palette[k]}
                        onChange={(e) => {
                          const themes = [...draft.themes];
                          themes[idx] = {
                            ...th,
                            palette: { ...th.palette, [k]: e.target.value },
                          };
                          setDraft({ ...draft, themes });
                        }}
                      />
                      <span className="capitalize">{k}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* DECKS TAB */}
        {tab === 'decks' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 overflow-x-auto">
            <h2 className="font-display font-bold text-lg mb-4">
              {draft.decks[0]?.name} (số lượng lá theo số người)
            </h2>
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs">
                  <th className="py-2 pr-4">Thẻ bài</th>
                  {(['2', '3', '4', '5', '6'] as const).map((n) => (
                    <th key={n} className="py-2 px-2 text-center">
                      {n} người
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draft.cards
                  .filter((c) => c.type !== 'bomb')
                  .map((card) => (
                    <tr key={card.id} className="border-b border-slate-800/60">
                      <td className="py-2.5 pr-4 font-semibold">
                        {card.icon} {card.name}
                      </td>
                      {(['2', '3', '4', '5', '6'] as const).map((n) => {
                        const qty = draft.decks[0].countsByPlayerCount[n]?.[card.id] ?? 0;
                        return (
                          <td key={n} className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={30}
                              value={qty}
                              onChange={(e) => {
                                const decks = structuredClone(draft.decks);
                                const counts = (decks[0].countsByPlayerCount[n] ??= {});
                                counts[card.id] = Math.max(
                                  0,
                                  Number(e.target.value)
                                );
                                setDraft({ ...draft, decks });
                              }}
                              className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center font-mono"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {/* RULES TAB */}
        {tab === 'rules' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.ruleSets.map((rs, idx) => (
              <div key={rs.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
                <div className="font-display font-bold text-base">{rs.name}</div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-400">Bài khởi đầu</span>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={rs.startingHandSize}
                      onChange={(e) => {
                        const ruleSets = [...draft.ruleSets];
                        ruleSets[idx] = { ...rs, startingHandSize: Number(e.target.value) };
                        setDraft({ ...draft, ruleSets });
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-400">Gỡ bom khởi đầu</span>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      value={rs.startingDefuseCount}
                      onChange={(e) => {
                        const ruleSets = [...draft.ruleSets];
                        ruleSets[idx] = { ...rs, startingDefuseCount: Number(e.target.value) };
                        setDraft({ ...draft, ruleSets });
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* PUBLISH & SIMULATE TAB */}
        {tab === 'publish' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <PlayCircle className="w-5 h-5 text-amber-400" /> Chơi thử nhanh 100 ván với Bot
              </h3>
              <p className="text-xs text-slate-400">
                Kiểm tra cân bằng bộ bài hiện tại (4 người chơi) trước khi xuất bản.
              </p>
              <button
                type="button"
                onClick={runSimulation}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2.5 text-sm min-h-[44px]"
              >
                Chạy mô phỏng 100 ván
              </button>

              {simResult && (
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 text-xs space-y-2">
                  <div>
                    Hoàn thành: <b>{simResult.completedGames}/{simResult.gamesRun}</b> ván
                  </div>
                  <div>
                    Số vòng trung bình: <b>{simResult.averageRounds}</b> vòng
                  </div>
                  <div className="pt-1">
                    <div className="text-slate-400 mb-1">Tỉ lệ thắng theo ghế:</div>
                    <div className="grid grid-cols-4 gap-2">
                      {[0, 1, 2, 3].map((seat) => (
                        <div key={seat} className="rounded bg-slate-900 p-2 text-center">
                          <div className="text-slate-400">Ghế {seat + 1}</div>
                          <div className="font-bold text-amber-300">
                            {simResult.winsBySeat[seat] ?? 0}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <History className="w-5 h-5 text-sky-400" /> Lịch sử phiên bản đã xuất bản
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {history.map((h) => (
                  <div
                    key={h.version}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">Phiên bản v{h.version}</div>
                      <div className="text-slate-400">
                        {h.publishedAt ? new Date(h.publishedAt).toLocaleString('vi-VN') : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => rollback(h.version)}
                      className="rounded-lg border border-slate-700 hover:bg-slate-800 px-3 py-1.5 font-semibold"
                    >
                      Khôi phục
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

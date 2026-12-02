import { useEffect, useState } from 'react';
import {
  AVATAR_OPTIONS,
  DEFAULT_CONTENT_BUNDLE,
  type ContentBundle,
} from '@cbg/schema';
import { LobbyPage } from './pages/LobbyPage';
import { RoomPage } from './pages/RoomPage';
import { AdminPage } from './pages/AdminPage';
import { apiUrl } from './utils/api';

type RouteView =
  | { kind: 'lobby'; initialRoom?: string }
  | { kind: 'room'; code: string }
  | { kind: 'admin' };

function parseInitialRoute(): RouteView {
  const path = window.location.pathname;
  if (path.startsWith('/admin')) return { kind: 'admin' };
  const roomMatch = path.match(/^\/room\/([A-Za-z0-9]+)/);
  if (roomMatch) return { kind: 'room', code: roomMatch[1].toUpperCase() };
  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  return { kind: 'lobby', initialRoom: inviteRoom?.toUpperCase() ?? '' };
}

export function App() {
  const [route, setRoute] = useState<RouteView>(parseInitialRoute);
  const [bundle, setBundle] = useState<ContentBundle>(DEFAULT_CONTENT_BUNDLE);

  const [playerName, setPlayerName] = useState<string>(
    () => localStorage.getItem('cbg_player_name') ?? ''
  );
  const [playerAvatar, setPlayerAvatar] = useState<string>(
    () => localStorage.getItem('cbg_player_avatar') ?? AVATAR_OPTIONS[0]
  );

  useEffect(() => {
    fetch(apiUrl('/api/content/published'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ContentBundle | null) => {
        if (data?.cards) setBundle(data);
      })
      .catch(() => {
        // Fallback to DEFAULT_CONTENT_BUNDLE
      });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseInitialRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigate(next: RouteView, url: string) {
    window.history.pushState(null, '', url);
    setRoute(next);
  }

  function handleChangeIdentity(name: string, avatar: string) {
    setPlayerName(name);
    setPlayerAvatar(avatar);
    localStorage.setItem('cbg_player_name', name);
    localStorage.setItem('cbg_player_avatar', avatar);
  }

  if (route.kind === 'admin') {
    return (
      <AdminPage
        onBack={() => navigate({ kind: 'lobby' }, '/')}
        onPublished={(next) => setBundle(next)}
      />
    );
  }

  if (route.kind === 'room') {
    return (
      <RoomPage
        roomCode={route.code}
        playerName={playerName}
        playerAvatar={playerAvatar}
        initialBundle={bundle}
        onLeave={() => navigate({ kind: 'lobby' }, '/')}
      />
    );
  }

  return (
    <LobbyPage
      bundle={bundle}
      playerName={playerName}
      playerAvatar={playerAvatar}
      initialRoomCode={route.initialRoom}
      onChangeIdentity={handleChangeIdentity}
      onJoinRoom={(code) => navigate({ kind: 'room', code }, `/room/${code}`)}
      onOpenAdmin={() => navigate({ kind: 'admin' }, '/admin')}
    />
  );
}
export default App;

import React, { useState, useMemo, useEffect } from 'react';
import { Compass, Sliders, MessageCircle, UserCheck, LogIn, UserPlus, LogOut } from 'lucide-react';
import {
  INITIAL_ROOMMATES,
  DEFAULT_USER_VIBE,
  INITIAL_MATCHED_IDS,
  INITIAL_CHATS,
  computeCompatibility,
} from './data/roommates';
import DiscoverDeck from './components/DiscoverDeck';
import VibeQuizView from './components/VibeQuizView';
import MatchesHub from './components/MatchesHub';
import ProfileStudio from './components/ProfileStudio';
import { RoomieDossierModal, MatchCelebrationModal } from './components/Modals';
import AuthModal from './components/AuthModal';
import { MiniAvatar } from './components/RoomieArt';

const DEFAULT_MY_PROFILE = {
  name: 'Alex Morgan',
  role: 'Product Strategist',
  neighborhood: 'Mission District',
  budget: 1480,
  hasPlace: false,
  quote:
    'Respectful of quiet mornings, happy to split Sunday farmer’s market hauls, and always keeps the kitchen sink clear.',
  greenFlags: ['Pays rent on 1st', 'Headphones for calls', 'Brings fresh coffee beans'],
  theme: {
    wall: '#F3E9D7',
    accent: '#DF5E42',
    secondary: '#1B3B2B',
    sky: '#F9C9A7',
    skin: '#E0AC8B',
    hair: '#26211F',
    shirt: '#1B3B2B',
    hairStyle: 'waves',
    glasses: false,
    pet: null,
    motif: 'plants',
  },
};

function loadSaved(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState('discover'); // 'discover' | 'quiz' | 'matches' | 'profile'
  const [userVibe, setUserVibe] = useState(() => loadSaved('rm_vibe_v1', DEFAULT_USER_VIBE));
  const [matchedIds, setMatchedIds] = useState(() => loadSaved('rm_matches_v1', INITIAL_MATCHED_IDS));
  const [passedIds, setPassedIds] = useState([]);
  const [history, setHistory] = useState([]);
  const [chats, setChats] = useState(() => loadSaved('rm_chats_v1', INITIAL_CHATS));
  const [myProfile, setMyProfile] = useState(() => loadSaved('rm_profile_v1', DEFAULT_MY_PROFILE));

  const [dossierRoomie, setDossierRoomie] = useState(null);
  const [celebratingMatch, setCelebratingMatch] = useState(null);
  const [chatTargetId, setChatTargetId] = useState(null);
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(() => loadSaved('rm_session_v1', null));
  const [authModalMode, setAuthModalMode] = useState(null); // null | 'signin' | 'signup'

  useEffect(() => {
    try {
      localStorage.setItem('rm_vibe_v1', JSON.stringify(userVibe));
      localStorage.setItem('rm_matches_v1', JSON.stringify(matchedIds));
      localStorage.setItem('rm_chats_v1', JSON.stringify(chats));
      localStorage.setItem('rm_profile_v1', JSON.stringify(myProfile));
      if (currentUser) {
        localStorage.setItem('rm_session_v1', JSON.stringify(currentUser));
      } else {
        localStorage.removeItem('rm_session_v1');
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [userVibe, matchedIds, chats, myProfile, currentUser]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleAuthSuccess = (user, isNewAccount) => {
    setCurrentUser(user);
    setAuthModalMode(null);
    setMyProfile((prev) => ({
      ...prev,
      name: user.name || prev.name,
      neighborhood: user.neighborhood || prev.neighborhood,
      budget: user.budget || prev.budget,
    }));
    if (user.budget) {
      setUserVibe((prev) => ({ ...prev, maxBudget: user.budget }));
    }
    showToast(
      isNewAccount
        ? `Welcome to RoomieMatch, ${user.name.split(' ')[0]}!`
        : `Signed in as ${user.name.split(' ')[0]}`
    );
  };

  const handleSignOut = () => {
    setCurrentUser(null);
    showToast('Signed out');
  };

  const roommatesWithCompat = useMemo(() => {
    return INITIAL_ROOMMATES.map((roomie) => ({
      roomie,
      compat: computeCompatibility(userVibe, roomie),
    })).sort((a, b) => b.compat.overall - a.compat.overall);
  }, [userVibe]);

  const matchedRoommates = useMemo(() => {
    return roommatesWithCompat.filter(({ roomie }) => matchedIds.includes(roomie.id));
  }, [roommatesWithCompat, matchedIds]);

  const handleDeckAction = (roomieId, type) => {
    setHistory((prev) => [...prev, { roomieId, type }]);

    if (type === 'pass') {
      setPassedIds((prev) => (prev.includes(roomieId) ? prev : [...prev, roomieId]));
      return;
    }

    if (type === 'like' || type === 'super') {
      if (!matchedIds.includes(roomieId)) {
        setMatchedIds((prev) => [roomieId, ...prev]);
      }
      const found = roommatesWithCompat.find((item) => item.roomie.id === roomieId);
      if (found) {
        setCelebratingMatch(found);
      }
      if (type === 'super') {
        showToast('Priority Vibe Match sent!');
      }
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    if (last.type === 'pass') {
      setPassedIds((prev) => prev.filter((id) => id !== last.roomieId));
    } else {
      setMatchedIds((prev) => prev.filter((id) => id !== last.roomieId));
    }
    showToast('Undid last swipe');
  };

  const handleSendMessage = (roomieId, text) => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const outgoing = {
      id: `you-${Date.now()}`,
      sender: 'you',
      text,
      time: nowLabel,
    };

    setChats((prev) => ({
      ...prev,
      [roomieId]: [...(prev[roomieId] || []), outgoing],
    }));

    // Simulate natural housemate reply once if they haven't auto-replied yet
    const roomieObj = INITIAL_ROOMMATES.find((r) => r.id === roomieId);
    const existing = chats[roomieId] || [];
    const alreadyAutoReplied = existing.some((m) => m.id.startsWith('auto-'));

    if (roomieObj && !alreadyAutoReplied) {
      setTimeout(() => {
        setChats((prev) => ({
          ...prev,
          [roomieId]: [
            ...(prev[roomieId] || []),
            {
              id: `auto-${Date.now()}`,
              sender: 'them',
              text: roomieObj.autoReply,
              time: 'Just now',
            },
          ],
        }));
      }, 900);
    }
  };

  const dossierCompat = dossierRoomie
    ? roommatesWithCompat.find((r) => r.roomie.id === dossierRoomie.id)?.compat
    : null;

  return (
    <div className="app-shell">
      {/* Top Navigation */}
      <header className="top-nav">
        <button className="brand-lockup" onClick={() => setActiveView('discover')}>
          <div className="brand-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M3 10.5L12 3L21 10.5V20C21 20.55 20.55 21 20 21H4C3.45 21 3 20.55 3 20V10.5Z"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="13.5" r="2.6" fill="#E3A02B" />
            </svg>
          </div>
          <div>
            <div className="brand-title">RoomieMatch</div>
            <div className="brand-sub">Find Your Perfect Roommate</div>
          </div>
        </button>

        <nav className="nav-pills" aria-label="Main navigation">
          <button
            className={`nav-pill ${activeView === 'discover' ? 'active' : ''}`}
            onClick={() => setActiveView('discover')}
          >
            <Compass size={16} /> Discover
          </button>
          <button
            className={`nav-pill ${activeView === 'quiz' ? 'active' : ''}`}
            onClick={() => setActiveView('quiz')}
          >
            <Sliders size={16} /> Vibe Quiz
          </button>
          <button
            className={`nav-pill ${activeView === 'matches' ? 'active' : ''}`}
            onClick={() => setActiveView('matches')}
          >
            <MessageCircle size={16} /> Matches
            <span className="nav-badge">{matchedRoommates.length}</span>
          </button>
          <button
            className={`nav-pill ${activeView === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveView('profile')}
          >
            <UserCheck size={16} /> My Card
          </button>
        </nav>

        <div className="nav-actions">
          <button className="vibe-chip-btn" onClick={() => setActiveView('quiz')}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: 'var(--mint)',
              }}
            />
            Cap: <span className="mono-num">${userVibe.maxBudget}</span>
          </button>

          {currentUser ? (
            <>
              <button
                className="account-chip"
                onClick={() => setActiveView('profile')}
                title={`Signed in as ${currentUser.email}`}
              >
                <MiniAvatar theme={myProfile.theme} size={28} />
                <span>{currentUser.name.split(' ')[0]}</span>
              </button>
              <button
                className="signout-btn"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <>
              <button
                className="btn-ghost nav-auth-btn"
                onClick={() => setAuthModalMode('signin')}
              >
                <LogIn size={14} /> Sign In
              </button>
              <button
                className="btn-primary nav-auth-btn"
                onClick={() => setAuthModalMode('signup')}
              >
                <UserPlus size={14} /> Sign Up
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main>
        {activeView === 'discover' && (
          <DiscoverDeck
            roommatesWithCompat={roommatesWithCompat}
            matchedIds={matchedIds}
            passedIds={passedIds}
            onAction={handleDeckAction}
            onUndo={handleUndo}
            onResetDeck={() => {
              setPassedIds([]);
              showToast('Passed profiles restored');
            }}
            canUndo={history.length > 0}
            userVibe={userVibe}
            onOpenDossier={(r) => setDossierRoomie(r)}
            onOpenQuiz={() => setActiveView('quiz')}
          />
        )}

        {activeView === 'quiz' && (
          <VibeQuizView
            userVibe={userVibe}
            setUserVibe={setUserVibe}
            rankedRoommates={roommatesWithCompat}
            onSelectRoomie={(r) => setDossierRoomie(r)}
            onBackToDiscover={() => setActiveView('discover')}
          />
        )}

        {activeView === 'matches' && (
          <MatchesHub
            matchedRoommates={matchedRoommates}
            chats={chats}
            onSendMessage={handleSendMessage}
            onOpenDossier={(r) => setDossierRoomie(r)}
            initialSelectedId={chatTargetId}
          />
        )}

        {activeView === 'profile' && (
          <ProfileStudio myProfile={myProfile} setMyProfile={setMyProfile} />
        )}
      </main>

      {/* Dossier Modal */}
      <RoomieDossierModal
        roomie={dossierRoomie}
        compat={dossierCompat}
        isMatched={dossierRoomie ? matchedIds.includes(dossierRoomie.id) : false}
        onClose={() => setDossierRoomie(null)}
        onConnect={handleDeckAction}
        onGoToChat={(id) => {
          setChatTargetId(id);
          setActiveView('matches');
        }}
      />

      {/* Match Celebration Modal */}
      <MatchCelebrationModal
        roomie={celebratingMatch?.roomie}
        compatScore={celebratingMatch?.compat.overall}
        myTheme={myProfile.theme}
        onClose={() => setCelebratingMatch(null)}
        onStartChat={(id) => {
          setCelebratingMatch(null);
          setChatTargetId(id);
          setActiveView('matches');
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        initialMode={authModalMode}
        onClose={() => setAuthModalMode(null)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Subtle Toast */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--ink-primary)',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 600,
            boxShadow: '0 12px 30px rgba(0,0,0,0.2)',
            zIndex: 100,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

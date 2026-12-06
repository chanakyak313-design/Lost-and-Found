import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Bell, BriefcaseBusiness, Check, ChevronDown,
  Compass, FileText, HeartHandshake, KeyRound, LayoutDashboard, LogOut,
  MapPin, Menu, PackageSearch, Plus, Search, ShieldCheck, Sparkles, Trophy,
  UserRound, X,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { AdminDashboard, Claims, Matches, RealRewards } from './FeatureViews.jsx';
import { ClaimModal, ItemDetailModal } from './components/ItemModals.jsx';
import { CampusMapView, CommandPalette } from './components/MapAndCommand.jsx';

const configuredApi = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const API = configuredApi.endsWith('/api') ? configuredApi : `${configuredApi}/api`;
const categories = ['All items', 'Electronics', 'Bags', 'Keys', 'Documents', 'Clothing', 'Accessories'];
const HOTSPOTS = ['Main Library', 'Student Union', 'Campus Cafe', 'Science Quad', 'Sports Complex', 'Hostel & Dorms'];
const DETAIL_CHIPS = ['Scratch on corner', 'Keychain attached', 'Sticker on cover', 'ID inside', 'Protective case'];

async function request(path, options = {}) {
  const token = localStorage.getItem('foundly_token');
  const response = await fetch(`${API.replace(/\/$/, '')}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || 'The request could not be completed.');
  return result;
}

function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('foundly_user') || 'null'));
  const [view, setView] = useState(user ? 'dashboard' : 'welcome');
  const [items, setItems] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsError, setItemsError] = useState('');
  const [toast, setToast] = useState('');
  const [socket, setSocket] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [claimItem, setClaimItem] = useState(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [draftPrefill, setDraftPrefill] = useState(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('foundly_token');
    if (!token) {
      localStorage.removeItem('foundly_user');
      setUser(null);
      return undefined;
    }
    request('/auth/me')
      .then((result) => {
        const currentUser = result.data?.user;
        if (!currentUser) throw new Error('Session is invalid.');
        setUser(currentUser);
        localStorage.setItem('foundly_user', JSON.stringify(currentUser));
      })
      .catch(() => {
        localStorage.removeItem('foundly_token');
        localStorage.removeItem('foundly_user');
        setUser(null);
      });
    return undefined;
  }, []);

  useEffect(() => {
    setItemsLoading(true);
    request('/items?limit=40')
      .then((result) => {
        setItems(result.data?.items || []);
        setItemsError('');
      })
      .catch((error) => setItemsError(error.message || 'Could not load campus items.'))
      .finally(() => setItemsLoading(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    request('/notifications?limit=30')
      .then((res) => {
        const list = res.data?.notifications || [];
        setUnreadCount(list.filter((n) => !n.read).length);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    const token = localStorage.getItem('foundly_token');
    if (!token || !user) return undefined;
    const socketOrigin = API.replace(/\/api\/?$/, '').replace(/\/$/, '') || window.location.origin;
    const nextSocket = io(socketOrigin, { auth: { token } });
    setSocket(nextSocket);
    nextSocket.on('connect', () => nextSocket.emit('join', user.id || user._id));
    const refresh = (message) => {
      setToast(message);
      setUnreadCount((c) => c + 1);
      request('/items?limit=40')
        .then((result) => setItems(result.data?.items || []))
        .catch(() => {});
    };
    nextSocket.on('itemCreated', () => refresh('A new campus item was posted.'));
    nextSocket.on('matchFound', () => refresh('Foundly found a possible match for you.'));
    nextSocket.on('newClaim', () => refresh('Someone sent a claim on an item.'));
    nextSocket.on('claimUpdate', () => refresh('A claim status was updated.'));
    nextSocket.on('chatMessage', () => setToast('New message in your handover chat.'));
    return () => {
      nextSocket.disconnect();
      setSocket(null);
    };
  }, [user]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  function login(nextUser) {
    setUser(nextUser);
    localStorage.setItem('foundly_user', JSON.stringify(nextUser));
    setView('dashboard');
  }

  function logout() {
    localStorage.removeItem('foundly_token');
    localStorage.removeItem('foundly_user');
    setUser(null);
    setView('welcome');
  }

  const notify = useCallback((message) => setToast(message), []);

  async function createItem(form) {
    try {
      let images = [];
      if (form.files?.length) {
        const uploadData = new FormData();
        form.files.forEach((file) => uploadData.append('images', file));
        const token = localStorage.getItem('foundly_token');
        const uploadResponse = await fetch(`${API.replace(/\/$/, '')}/upload`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: uploadData,
        });
        const uploadResult = await uploadResponse.json().catch(() => ({}));
        if (!uploadResponse.ok) throw new Error(uploadResult.message || 'Image upload failed.');
        images = uploadResult.data?.files || [];
      }
      const result = await request('/items', {
        method: 'POST',
        body: JSON.stringify({
          type: form.type,
          title: form.title,
          category: form.category,
          description: form.description,
          dateOccurred: form.dateOccurred,
          location: { name: form.location },
          images,
        }),
      });
      const item = result.data?.item;
      if (!item) throw new Error('The server did not return the new item.');
      setItems((current) => [item, ...current]);
      setDraftPrefill(null);
      setView('browse');
      notify('Your post is live. We will watch for a match.');
    } catch (error) {
      notify(error.message || 'Could not publish your post. Please try again.');
    }
  }

  if (!user) return <AuthScreen onLogin={login} />;

  return (
    <div className="app-shell app-enter">
      <Sidebar
        view={view}
        setView={setView}
        user={user}
        unreadCount={unreadCount}
        onLogout={logout}
      />
      <main className="main-content">
        <Topbar
          user={user}
          view={view}
          unreadCount={unreadCount}
          onMenu={() => setView('menu')}
          onOpenCmd={() => setCmdOpen(true)}
          setView={setView}
        />

        {view === 'dashboard' && (
          <Dashboard
            items={items}
            loading={itemsLoading}
            itemsError={itemsError}
            setView={setView}
            notify={notify}
            user={user}
            onInspect={setDetailItem}
            onClaim={setClaimItem}
          />
        )}
        {view === 'browse' && (
          <Browse
            items={items}
            loading={itemsLoading}
            notify={notify}
            onInspect={setDetailItem}
            onClaim={setClaimItem}
          />
        )}
        {view === 'map' && <CampusMapView items={items} onInspect={setDetailItem} />}
        {view === 'create' && (
          <CreatePost
            user={user}
            prefill={draftPrefill}
            onClearPrefill={() => setDraftPrefill(null)}
            onCreated={createItem}
          />
        )}
        {view === 'rewards' && <RealRewards request={request} notify={notify} user={user} />}
        {view === 'matches' && <Matches request={request} notify={notify} socket={socket} user={user} />}
        {view === 'claims' && <Claims request={request} notify={notify} items={items} user={user} />}
        {view === 'admin' && user.role === 'admin' && <AdminDashboard request={request} notify={notify} />}
        {view === 'profile' && <Profile user={user} onLogout={logout} notify={notify} />}
        {view === 'notifications' && (
          <Notifications notify={notify} onClearUnread={() => setUnreadCount(0)} />
        )}
        {view === 'menu' && <MobileMenu setView={setView} />}
      </main>

      <MobileBottomNav view={view} setView={setView} />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={items}
        setView={setView}
        onInspect={setDetailItem}
      />

      {detailItem && (
        <ItemDetailModal
          item={detailItem}
          formatDate={formatDate}
          notify={notify}
          onClose={() => setDetailItem(null)}
          onOpenClaim={(it) => {
            setDetailItem(null);
            setClaimItem(it);
          }}
          onReportFoundMatch={(lostItem) => {
            setDetailItem(null);
            setDraftPrefill({
              type: 'found',
              title: lostItem.title,
              category: lostItem.category || 'Electronics',
              location: lostItem.location?.name || '',
              description: `Found item matching lost report "${lostItem.title}".`,
            });
            setView('create');
          }}
        />
      )}
      {claimItem && (
        <ClaimModal
          item={claimItem}
          request={request}
          notify={notify}
          onClose={() => setClaimItem(null)}
        />
      )}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
    </div>
  );
}

function AuthScreen({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await request(`/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (result.data?.token) localStorage.setItem('foundly_token', result.data.token);
      if (!result.data?.user) throw new Error('The server did not return a user session.');
      onLogin(result.data.user);
    } catch (err) {
      setError(err.message || 'Could not reach Foundly. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-art">
        <div className="brand-mark"><Compass size={22} /> foundly</div>
        <div className="art-copy">
          <span className="eyebrow">THE CAMPUS MEMORY</span>
          <h1>Small things<br /><em>find their way</em><br />back.</h1>
          <p>A thoughtful lost &amp; found for the places you know best.</p>
        </div>
        <div className="art-stamp"><Sparkles size={15} /> AI-assisted matching</div>
      </div>
      <div className="auth-panel">
        <div className="mobile-brand"><Compass size={21} /> foundly</div>
        <div className="auth-intro">
          <span className="eyebrow">WELCOME BACK</span>
          <h2>{mode === 'login' ? 'Good to see you.' : 'Join the circle.'}</h2>
          <p>{mode === 'login' ? 'Pick up where you left off.' : 'Make campus a little more connected.'}</p>
        </div>
        <form onSubmit={submit} className="auth-form">
          {mode === 'signup' && (
            <label>Full name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></label>
          )}
          <label>Campus email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@campus.edu" /></label>
          <label>Password<input required minLength="8" maxLength="128" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-btn wide" disabled={loading}>
            {loading ? 'Opening Foundly...' : mode === 'login' ? 'Enter Foundly' : 'Create account'} <ArrowRight size={18} />
          </button>
        </form>
        <button className="switch-auth" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'New here? Create an account' : 'Already a member? Sign in'}
        </button>
        <p className="auth-note"><ShieldCheck size={15} /> Your campus details stay private.</p>
      </div>
    </div>
  );
}

function Sidebar({ view, setView, user, unreadCount, onLogout }) {
  const links = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Overview' },
    { id: 'browse', icon: PackageSearch, label: 'Explore items' },
    { id: 'map', icon: MapPin, label: 'Campus map' },
    { id: 'create', icon: Plus, label: 'Post an item' },
    { id: 'matches', icon: Sparkles, label: 'Matches' },
    { id: 'claims', icon: ShieldCheck, label: 'My claims' },
    { id: 'notifications', icon: Bell, label: 'Notifications', badge: unreadCount },
  ];
  return (
    <aside className="sidebar">
      <div className="brand"><Compass size={22} /> foundly</div>
      <div className="side-label">Your space</div>
      <nav>
        {links.map(({ id, icon: Icon, label, badge }) => (
          <button className={`nav-link ${view === id ? 'active' : ''}`} key={id} onClick={() => setView(id)}>
            <Icon size={18} />
            <span>{label}</span>
            {badge > 0 && <b>{badge}</b>}
          </button>
        ))}
      </nav>
      <div className="side-label second">Community</div>
      <nav>
        <button className={`nav-link ${view === 'rewards' ? 'active' : ''}`} onClick={() => setView('rewards')}>
          <Trophy size={18} /><span>Good deeds</span>
        </button>
        <button className={`nav-link ${view === 'profile' ? 'active' : ''}`} onClick={() => setView('profile')}>
          <UserRound size={18} /><span>My profile</span>
        </button>
        {user.role === 'admin' && (
          <button className={`nav-link ${view === 'admin' ? 'active' : ''}`} onClick={() => setView('admin')}>
            <ShieldCheck size={18} /><span>Admin</span>
          </button>
        )}
      </nav>
      <div className="side-bottom">
        <div className="mini-profile">
          <div className="avatar">{(user.name || 'C').slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{user.name || 'Campus member'}</strong>
            <small>{user.rewardPoints || 0} points</small>
          </div>
          <ChevronDown size={15} />
        </div>
        <button className="logout-btn" onClick={onLogout}><LogOut size={15} /> Sign out</button>
      </div>
    </aside>
  );
}

function Topbar({ user, view, unreadCount, onMenu, onOpenCmd, setView }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const hour = now.getHours();
  const greeting =
    hour >= 5 && hour < 12 ? 'Good morning'
      : hour >= 12 && hour < 17 ? 'Good afternoon'
      : hour >= 17 && hour < 21 ? 'Good evening'
      : 'Good night';

  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  }).format(now).toUpperCase();

  const titles = {
    dashboard: greeting,
    browse: 'Explore the campus',
    map: 'Campus hotspots',
    create: 'Make a post',
    rewards: 'Your good deeds',
    profile: 'Personal details',
    notifications: 'Notifications',
    matches: 'Your possible matches',
    claims: 'Your claims',
    admin: 'Admin dashboard',
    menu: 'Menu',
  };

  return (
    <header className="topbar">
      <button className="mobile-menu" onClick={onMenu} aria-label="Open menu" title="Open menu">
        <Menu size={21} />
      </button>
      <div>
        <span className="top-kicker">{dateLabel}</span>
        <h2>
          {titles[view] || 'Foundly'}
          {view === 'dashboard' && <span className="hello">, {user.name?.split(' ')[0] || 'friend'}</span>}
        </h2>
      </div>
      <div className="top-actions">
        <button className="cmd-trigger" onClick={onOpenCmd} title="Quick search (Ctrl+K)">
          <Search size={14} /> <span>Quick jump</span> <kbd>⌘K</kbd>
        </button>
        <button
          className={`icon-btn ${unreadCount > 0 ? 'notification' : ''}`}
          onClick={() => setView('notifications')}
          aria-label="Open notifications"
          title="Open notifications"
        >
          <Bell size={19} />
          {unreadCount > 0 && <i />}
        </button>
        <button className="top-avatar" onClick={() => setView('profile')} aria-label="Open profile" title="Open profile">
          {(user.name || 'C').slice(0, 1).toUpperCase()}
        </button>
      </div>
    </header>
  );
}

function Dashboard({ items, loading, itemsError, setView, notify, user, onInspect, onClaim }) {
  const found = items.filter((item) => item.type === 'found').length;
  const lost = items.filter((item) => item.type === 'lost').length;
  return (
    <div className="page fade-in">
      <section className="hero-banner">
        <div>
          <span className="eyebrow warm">CAMPUS PULSE</span>
          <h1>What’s looking<br /><em>for you?</em></h1>
          <p>There are <strong>{found} new finds</strong> and <strong>{lost} lost reports</strong> around campus right now.</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="primary-btn" onClick={() => setView('browse')}>Explore new finds <ArrowRight size={17} /></button>
            <button className="hero-ghost-btn" onClick={() => setView('map')}><MapPin size={15} /> Campus Map</button>
          </div>
        </div>
        <div className="hero-illustration">
          <div className="sun" />
          <div className="hero-card card-one"><KeyRound size={20} /><strong>Keys</strong><small>Campus reports</small></div>
          <div className="hero-card card-two"><HeartHandshake size={20} /><strong>Community</strong><small>helping each other</small></div>
          <div className="hero-ring" />
        </div>
      </section>

      {itemsError && <div className="error-banner">{itemsError}</div>}

      <div className="section-heading">
        <div><span className="eyebrow">JUST IN</span><h3>Recent activity</h3></div>
        <button className="text-btn" onClick={() => setView('browse')}>View all <ArrowRight size={15} /></button>
      </div>

      {loading ? (
        <div className="item-grid">
          {[1, 2, 3].map((k) => <div className="item-card skeleton-card" key={k} />)}
        </div>
      ) : (
        <div className="item-grid">
          {items.slice(0, 3).map((item) => (
            <ItemCard item={item} key={item._id} notify={notify} onInspect={onInspect} onClaim={onClaim} />
          ))}
        </div>
      )}

      {!loading && !itemsError && items.length === 0 && (
        <div className="empty-state"><PackageSearch size={35} /><h3>No campus reports yet</h3><p>Be the first person to post a lost or found item.</p></div>
      )}

      <div className="dashboard-lower">
        <div className="good-deed">
          <div className="deed-icon"><Sparkles size={20} /></div>
          <div>
            <span className="eyebrow">A LITTLE EXTRA</span>
            <h3>Good deeds add up.</h3>
            <p>Share a found item and earn points toward your campus impact score.</p>
          </div>
          <button className="round-arrow" onClick={() => setView('create')}><ArrowRight size={18} /></button>
        </div>
        <div className="impact-card">
          <span className="eyebrow">YOUR IMPACT</span>
          <strong>{user.rewardPoints || 0}</strong>
          <p>points earned</p>
          <div className="progress"><i style={{ width: `${Math.min((user.rewardPoints || 0) / 2, 100)}%` }} /></div>
        </div>
      </div>
    </div>
  );
}

function Browse({ items, loading, notify, onInspect, onClaim }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All items');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');

  const filtered = useMemo(() => {
    const savedIds = JSON.parse(localStorage.getItem('foundly_watchlist') || '[]');
    const list = items.filter((item) => {
      const catOk = filter === 'All items' || String(item.category || '').toLowerCase() === filter.toLowerCase();
      const typeOk = typeFilter === 'all' ? true : typeFilter === 'saved' ? savedIds.includes(item._id) : item.type === typeFilter;
      const textOk = `${item.title} ${item.description} ${item.location?.name || ''}`.toLowerCase().includes(query.toLowerCase());
      return catOk && typeOk && textOk;
    });
    return [...list].sort((a, b) => {
      const da = new Date(a.dateOccurred || a.createdAt || 0).getTime();
      const db = new Date(b.dateOccurred || b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? db - da : da - db;
    });
  }, [items, filter, query, typeFilter, sortOrder]);

  function findNearby() {
    if (!navigator.geolocation) { notify('Location is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(() => notify('Nearby reports are now prioritized.'), () => notify('Location access was not granted.'));
  }

  return (
    <div className="page fade-in">
      <div className="browse-intro">
        <div><span className="eyebrow">OPEN EYES, OPEN HEART</span><h1>Find what’s<br /><em>been found.</em></h1></div>
        <p>Browse the latest reports from your campus community. Something familiar?</p>
      </div>
      <div className="search-row">
        <div className="search-field"><Search size={19} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by item, place, or detail..." /></div>
        <select className="filter-btn" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} aria-label="Sort items">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
        <button className="filter-btn" onClick={findNearby}><Compass size={17} /> Nearby <ChevronDown size={15} /></button>
      </div>
      <div className="category-row">
        {['all', 'found', 'lost', 'saved'].map((t) => (
          <button key={t} className={typeFilter === t ? 'selected' : ''} onClick={() => setTypeFilter(t)}>
            {t === 'all' ? 'All types' : t === 'saved' ? 'Saved' : t === 'found' ? 'Found' : 'Lost'}
          </button>
        ))}
        <span className="cat-divider" />
        {categories.map((category) => (
          <button key={category} className={filter === category ? 'selected' : ''} onClick={() => setFilter(category)}>{category}</button>
        ))}
      </div>
      <div className="results-meta">
        <span><strong>{filtered.length}</strong> stories on the board</span>
        <span className="live-dot"><i /> Live updates</span>
      </div>
      {loading ? (
        <div className="item-grid browse-grid">
          {[1, 2, 3, 4, 5, 6].map((k) => <div className="item-card skeleton-card" key={k} />)}
        </div>
      ) : (
        <div className="item-grid browse-grid">
          {filtered.map((item) => (
            <ItemCard item={item} key={item._id} notify={notify} onInspect={onInspect} onClaim={onClaim} />
          ))}
        </div>
      )}
      {!loading && filtered.length === 0 && (
        <div className="empty-state"><PackageSearch size={35} /><h3>No matching finds yet</h3><p>Try another search or be the first to post one.</p></div>
      )}
    </div>
  );
}

function ItemCard({ item, notify, onInspect, onClaim }) {
  const [saved, setSaved] = useState(() => JSON.parse(localStorage.getItem('foundly_watchlist') || '[]').includes(item._id));
  function toggleSaved(e) {
    e.stopPropagation();
    const current = JSON.parse(localStorage.getItem('foundly_watchlist') || '[]');
    const next = saved ? current.filter((id) => id !== item._id) : [...new Set([...current, item._id])];
    localStorage.setItem('foundly_watchlist', JSON.stringify(next));
    setSaved(!saved);
    notify(saved ? 'Removed from your watchlist' : 'Saved to your watchlist');
  }
  function handleAction(e) {
    e.stopPropagation();
    if (item.type !== 'found') { onInspect(item); return; }
    onClaim(item);
  }
  const coverImage = item.images?.[0];
  const aiBrand = item.aiAnalysis?.brand;
  return (
    <article className={`item-card ${item.accent || 'mint'} clickable-card`} onClick={() => onInspect(item)}>
      <div className="item-top">
        <span className={`type-pill ${item.type}`}>{item.type === 'found' ? 'Found' : 'Lost'}</span>
        <button className="heart-btn" onClick={toggleSaved} aria-label={saved ? 'Remove from watchlist' : 'Save to watchlist'}>
          <HeartHandshake size={17} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      {coverImage ? (
        <div className="item-photo-wrap"><img src={coverImage} alt={item.title} className="item-photo" /></div>
      ) : (
        <div className="item-glyph">
          {item.category === 'Electronics' ? <BriefcaseBusiness /> : item.category === 'Keys' ? <KeyRound /> : item.category === 'Documents' ? <FileText /> : item.category === 'Bags' ? <BriefcaseBusiness /> : <PackageSearch />}
        </div>
      )}
      <div className="item-copy">
        <span className="category-label">{item.category}{aiBrand ? ` · ${aiBrand}` : ''}</span>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
      <div className="item-footer">
        <span><Compass size={14} /> {item.location?.name || 'Campus'}</span>
        <span>{formatDate(item.dateOccurred)}</span>
      </div>
      <button className="claim-btn" onClick={handleAction}>
        {item.type === 'found' ? 'This is mine' : 'View / Report found'} <ArrowRight size={15} />
      </button>
    </article>
  );
}

function CreatePost({ prefill, onClearPrefill, onCreated }) {
  const [form, setForm] = useState(() => ({
    type: prefill?.type || 'lost',
    title: prefill?.title || '',
    category: prefill?.category || 'Electronics',
    location: prefill?.location || '',
    description: prefill?.description || '',
    dateOccurred: new Date().toISOString().slice(0, 10),
    files: [],
  }));
  const [step, setStep] = useState(1);
  const [previews, setPreviews] = useState([]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleFiles(fileList) {
    const selected = [...fileList].slice(0, 5);
    update('files', selected);
    setPreviews(selected.map((f) => URL.createObjectURL(f)));
  }

  function appendChip(chip) {
    const sep = form.description.trim() ? ' · ' : '';
    update('description', `${form.description.trim()}${sep}${chip}`);
  }

  const qualityScore =
    (form.title.trim().length > 3 ? 25 : 0) +
    (form.location.trim().length > 2 ? 25 : 0) +
    (form.description.trim().length > 20 ? 30 : 0) +
    (form.files.length > 0 ? 20 : 0);

  return (
    <div className="page narrow-page fade-in">
      <div className="create-heading">
        <span className="eyebrow">STEP {step} OF 2</span>
        <h1>Put it out<br /><em>into the world.</em></h1>
        <p>The more detail you share, the smarter Foundly’s AI matching becomes.</p>
      </div>

      {prefill && (
        <div className="ai-insight-box" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Pre-filled from lost report <strong>{prefill.title}</strong></span>
          <button type="button" className="text-btn" onClick={onClearPrefill}>Clear</button>
        </div>
      )}

      <div className="stepper">
        <div className={step >= 1 ? 'on' : ''}><span>1</span> The essentials</div>
        <div className={step >= 2 ? 'on' : ''}><span>2</span> Details &amp; photos</div>
      </div>

      <form className="post-form" onSubmit={step === 1 ? (e) => { e.preventDefault(); setStep(2); } : (e) => { e.preventDefault(); onCreated(form); }}>
        {step === 1 ? (
          <>
            <label>
              What happened?
              <div className="segmented">
                <button type="button" className={form.type === 'lost' ? 'chosen' : ''} onClick={() => update('type', 'lost')}>I lost something</button>
                <button type="button" className={form.type === 'found' ? 'chosen' : ''} onClick={() => update('type', 'found')}>I found something</button>
              </div>
            </label>
            <label>What should we call it?<input required value={form.title} onChange={(e) => update('title', e.target.value)} placeholder="e.g. Navy blue Hydro Flask" /></label>
            <label>
              Category
              <select value={form.category} onChange={(e) => update('category', e.target.value)}>
                {categories.slice(1).map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <button className="primary-btn wide">Next step <ArrowRight size={17} /></button>
          </>
        ) : (
          <>
            <label>
              Where did it happen?
              <input required value={form.location} onChange={(e) => update('location', e.target.value)} placeholder="e.g. Main Library, second floor" />
              <div className="hotspot-chips">
                {HOTSPOTS.map((spot) => (
                  <button type="button" key={spot} className="mini-chip" onClick={() => update('location', spot)}>{spot}</button>
                ))}
              </div>
            </label>
            <label>When?<input required type="date" value={form.dateOccurred} onChange={(e) => update('dateOccurred', e.target.value)} /></label>
            <label>Photos (optional, up to 5 — Gemini Vision auto-tags colors &amp; brand)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => handleFiles(e.target.files)} /></label>
            {previews.length > 0 && (
              <div className="upload-previews">{previews.map((src, i) => <img key={i} src={src} alt={`Preview ${i + 1}`} />)}</div>
            )}
            <label>
              Tell the story
              <textarea required rows="4" value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Color, marks, what was inside, anything that could help..." />
              <div className="hotspot-chips">
                {DETAIL_CHIPS.map((c) => (
                  <button type="button" key={c} className="mini-chip" onClick={() => appendChip(c)}>+ {c}</button>
                ))}
              </div>
            </label>
            <div className="match-quality-bar">
              <span>Match readiness: <strong>{qualityScore}%</strong></span>
              <div className="progress"><i style={{ width: `${qualityScore}%` }} /></div>
            </div>
            <div className="form-actions">
              <button type="button" className="back-btn" onClick={() => setStep(1)}>Back</button>
              <button className="primary-btn">Publish post <Sparkles size={17} /></button>
            </div>
          </>
        )}
      </form>
      <p className="privacy-note"><ShieldCheck size={15} /> We never show your email publicly.</p>
    </div>
  );
}

function Profile({ user, onLogout, notify }) {
  const [name, setName] = useState(user.name || 'Campus member');
  const [department, setDepartment] = useState(user.department || '');
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      const result = await request('/auth/profile', { method: 'PUT', body: JSON.stringify({ name, department }) });
      localStorage.setItem('foundly_user', JSON.stringify(result.data?.user || { ...user, name, department }));
      notify('Profile updated');
    } catch (error) {
      notify(error.message || 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="page narrow-page fade-in">
      <div className="profile-head">
        <div className="profile-avatar">{name.slice(0, 1).toUpperCase()}</div>
        <div><span className="eyebrow">YOUR CORNER OF CAMPUS</span><h1>Make it yours.</h1><p>Keep your details current so good things find you.</p></div>
      </div>
      <div className="profile-form">
        <label>Display name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Campus email<input value={user.email || ''} disabled /></label>
        <label>Department<input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Design & Technology" /></label>
        <button className="primary-btn" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save changes'} <Check size={16} /></button>
      </div>
      <button className="danger-link" onClick={onLogout}><LogOut size={15} /> Sign out of Foundly</button>
    </div>
  );
}

function Notifications({ notify, onClearUnread }) {
  const [notices, setNotices] = useState([]);
  useEffect(() => {
    request('/notifications?limit=30')
      .then((result) => setNotices(result.data?.notifications || []))
      .catch((error) => notify(error.message || 'Could not load notifications.'));
  }, [notify]);

  async function markAllRead() {
    try {
      await request('/notifications/read-all', { method: 'PUT' });
      setNotices((current) => current.map((notice) => ({ ...notice, read: true })));
      onClearUnread?.();
      notify('All notifications marked as read');
    } catch (error) {
      notify(error.message || 'Could not update notifications.');
    }
  }

  return (
    <div className="page narrow-page fade-in">
      <div className="notice-head">
        <div><span className="eyebrow">KEEPING YOU IN THE LOOP</span><h1>Worth a look.</h1></div>
        <button className="text-btn" onClick={markAllRead}>Mark all read</button>
      </div>
      <div className="notice-list">
        {notices.length === 0 && (
          <div className="empty-state"><Bell size={30} /><h3>No notifications yet</h3><p>New matches and claim updates will appear here.</p></div>
        )}
        {notices.map((notice) => (
          <div className="notice" key={notice._id}>
            <div className="notice-icon"><Sparkles size={17} /></div>
            <div><h3>{notice.title}</h3><p>{notice.message}</p><small>{formatDate(notice.createdAt)}</small></div>
            <button onClick={() => notify('Notification details opened')}><X size={16} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function MobileMenu({ setView }) {
  const items = ['dashboard', 'browse', 'map', 'create', 'matches', 'claims', 'rewards', 'profile', 'notifications'];
  return (
    <div className="mobile-menu-page">
      <div className="mobile-menu-card">
        <span className="eyebrow">NAVIGATE</span>
        {items.map((item) => (
          <button key={item} onClick={() => setView(item)}>
            {item === 'create' ? <Plus size={18} /> : item === 'browse' ? <PackageSearch size={18} /> : item === 'map' ? <MapPin size={18} /> : item === 'rewards' ? <Trophy size={18} /> : item === 'profile' ? <UserRound size={18} /> : item === 'notifications' ? <Bell size={18} /> : item === 'matches' ? <Sparkles size={18} /> : item === 'claims' ? <ShieldCheck size={18} /> : <LayoutDashboard size={18} />}
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

function MobileBottomNav({ view, setView }) {
  const tabs = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Home' },
    { id: 'browse', icon: PackageSearch, label: 'Explore' },
    { id: 'create', icon: Plus, label: 'Post' },
    { id: 'map', icon: MapPin, label: 'Map' },
    { id: 'matches', icon: Sparkles, label: 'Matches' },
  ];
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {tabs.map(({ id, icon: Icon, label }) => (
        <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

function formatDate(date) {
  if (!date) return 'Recently';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default App;

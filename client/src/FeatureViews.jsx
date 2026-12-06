import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Gift,
  HeartHandshake,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';

export function Matches({ request, notify, socket, user }) {
  const [matches, setMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [schedulingId, setSchedulingId] = useState(null);
  const [handoverForm, setHandoverForm] = useState({ location: '', scheduledAt: '' });

  useEffect(() => {
    request('/matches')
      .then((result) => setMatches(result.data?.matches || result.data || []))
      .catch((error) => notify(error.message));
  }, [request, notify]);

  async function action(id, endpoint, body) {
    try {
      const result = await request(`/matches/${id}/${endpoint}`, {
        method: 'PUT',
        body: JSON.stringify(body || {}),
      });
      setMatches((current) =>
        current.map((match) =>
          match._id === id ? result.data?.match || match : match
        )
      );
      notify('Match updated');
      setSchedulingId(null);
    } catch (error) {
      notify(error.message || 'Could not update this match.');
    }
  }

  function submitHandover(e, matchId) {
    e.preventDefault();
    if (!handoverForm.location.trim() || !handoverForm.scheduledAt) return;
    action(matchId, 'handover', {
      location: handoverForm.location.trim(),
      scheduledAt: handoverForm.scheduledAt,
    });
  }

  return (
    <div className="page fade-in">
      <div className="section-heading">
        <div>
          <span className="eyebrow">SMART MATCHING &amp; HANDOVER</span>
          <h3>Your possible matches</h3>
        </div>
      </div>

      <div className="feature-list">
        {matches.length === 0 && (
          <Empty
            title="No matches yet"
            text="When Foundly spots a strong connection, it will appear here."
          />
        )}

        {matches.map((match) => {
          const bothConfirmed = match.lostUserConfirmed && match.foundUserConfirmed;
          const isHandoverScheduled =
            match.status === 'handover_scheduled' || Boolean(match.handover?.location);
          const isReturned = match.status === 'returned';

          return (
            <div className="feature-row match-row-col" key={match._id}>
              <div className="match-row-top">
                <div>
                  <span className="type-pill">{match.score}% match</span>
                  <h3>
                    {match.lostItem?.title || 'Lost item'}{' '}
                    <span className="muted">with</span>{' '}
                    {match.foundItem?.title || 'found item'}
                  </h3>
                  <p>
                    {(match.reasons || []).join(' · ') ||
                      'Foundly found a few promising similarities.'}
                  </p>
                  <small>Status: {String(match.status || 'pending').replaceAll('_', ' ')}</small>

                  {match.handover?.location && (
                    <div className="handover-pill">
                      <MapPin size={13} /> {match.handover.location}
                      {match.handover.scheduledAt && (
                        <>
                          {' · '}
                          <Calendar size={13} />{' '}
                          {new Date(match.handover.scheduledAt).toLocaleString()}
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="row-actions">
                  <button className="small-btn" onClick={() => setSelected(match)}>
                    <MessageCircle size={15} /> Chat
                  </button>
                  {!match.lostUserConfirmed && (
                    <button
                      className="small-btn"
                      onClick={() => action(match._id, 'confirm-lost')}
                    >
                      Confirm lost
                    </button>
                  )}
                  {!match.foundUserConfirmed && (
                    <button
                      className="small-btn"
                      onClick={() => action(match._id, 'confirm-found')}
                    >
                      Confirm found
                    </button>
                  )}
                  {bothConfirmed && !isReturned && (
                    <button
                      className="small-btn"
                      onClick={() => {
                        setSchedulingId(schedulingId === match._id ? null : match._id);
                        setHandoverForm({
                          location: match.handover?.location || '',
                          scheduledAt: '',
                        });
                      }}
                    >
                      <Calendar size={14} /> Schedule
                    </button>
                  )}
                  {isHandoverScheduled && !isReturned && (
                    <>
                      <button
                        className="small-btn"
                        onClick={() => action(match._id, 'return-lost')}
                      >
                        <Check size={14} /> Received
                      </button>
                      <button
                        className="small-btn"
                        onClick={() => action(match._id, 'return-found')}
                      >
                        <Check size={14} /> Handed over
                      </button>
                    </>
                  )}
                  <button
                    className="icon-btn"
                    title="Reject match"
                    onClick={() => action(match._id, 'reject')}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Visual Handover Stepper */}
              <div className="match-stepper">
                <span className="done">1. Matched</span>
                <span className={bothConfirmed ? 'done' : ''}>2. Confirmed</span>
                <span className={isHandoverScheduled || isReturned ? 'done' : ''}>
                  3. Handover Scheduled
                </span>
                <span className={isReturned ? 'done' : ''}>4. Returned</span>
              </div>

              {schedulingId === match._id && (
                <form
                  className="handover-inline-form"
                  onSubmit={(e) => submitHandover(e, match._id)}
                >
                  <input
                    required
                    placeholder="Safe campus spot (e.g., Library Help Desk)"
                    value={handoverForm.location}
                    onChange={(e) =>
                      setHandoverForm((f) => ({ ...f, location: e.target.value }))
                    }
                  />
                  <input
                    required
                    type="datetime-local"
                    value={handoverForm.scheduledAt}
                    onChange={(e) =>
                      setHandoverForm((f) => ({ ...f, scheduledAt: e.target.value }))
                    }
                  />
                  <button className="primary-btn" type="submit">
                    Save handover
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      {selected && (
        <Chat
          match={selected}
          request={request}
          notify={notify}
          socket={socket}
          user={user}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export function Chat({ match, request, notify, socket, user, onClose }) {
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    request(`/matches/${match._id}/messages`)
      .then((result) => setMessages(result.data?.messages || []))
      .catch((error) => notify(error.message));
  }, [match._id, request, notify]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleIncoming = (payload) => {
      const incomingMatchId = payload?.matchId || payload?.match;
      if (incomingMatchId && incomingMatchId !== match._id) return;
      const msg = payload?.message || payload;
      if (!msg?._id) return;
      setMessages((current) =>
        current.some((m) => m._id === msg._id) ? current : [...current, msg]
      );
    };
    socket.on('chatMessage', handleIncoming);
    return () => socket.off('chatMessage', handleIncoming);
  }, [socket, match._id]);

  async function send(event) {
    event.preventDefault();
    if (!message.trim()) return;
    try {
      const result = await request(`/matches/${match._id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
      const created = result.data?.message;
      if (created) {
        setMessages((current) =>
          current.some((m) => m._id === created._id)
            ? current
            : [...current, created]
        );
      }
      setMessage('');
    } catch (error) {
      notify(error.message || 'Message could not be sent.');
    }
  }

  const currentUserId = user?.id || user?._id;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="chat-panel" onClick={(e) => e.stopPropagation()}>
        <div className="chat-head">
          <div>
            <span className="eyebrow">PRIVATE HANDOVER CHAT</span>
            <h3>{match.lostItem?.title || 'Match conversation'}</h3>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="messages">
          {messages.length === 0 && (
            <Empty
              title="Start the conversation"
              text="Coordinate a safe campus handover here."
            />
          )}
          {messages.map((entry) => {
            const senderId = entry.sender?._id || entry.sender;
            const isMine = currentUserId && senderId === currentUserId;
            return (
              <div className={`message ${isMine ? 'mine' : ''}`} key={entry._id}>
                <strong>{isMine ? 'You' : entry.sender?.name || 'Member'}</strong>
                <p>{entry.message}</p>
              </div>
            );
          })}
        </div>

        <form className="message-form" onSubmit={send}>
          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Write a message..."
          />
          <button className="primary-btn">
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

export function Claims({ request, notify, items = [], user }) {
  const [claims, setClaims] = useState([]);
  const [incomingClaims, setIncomingClaims] = useState([]);

  useEffect(() => {
    request('/claims/my')
      .then((result) => setClaims(result.data?.claims || []))
      .catch((error) => notify(error.message));
  }, [request, notify]);

  useEffect(() => {
    const uid = user?.id || user?._id;
    if (!uid || !items.length) return;
    const myFoundItems = items.filter(
      (item) =>
        item.type === 'found' &&
        (item.reportedBy?._id === uid || item.reportedBy === uid)
    );
    if (myFoundItems.length === 0) return;

    Promise.all(
      myFoundItems.slice(0, 6).map((item) =>
        request(`/claims/item/${item._id}`)
          .then((res) =>
            (res.data?.claims || []).map((c) => ({ ...c, itemTitle: item.title }))
          )
          .catch(() => [])
      )
    ).then((nested) => setIncomingClaims(nested.flat()));
  }, [items, user, request]);

  async function reviewClaim(id, status) {
    try {
      await request(`/claims/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setIncomingClaims((current) =>
        current.map((c) => (c._id === id ? { ...c, status } : c))
      );
      notify(`Claim ${status}`);
    } catch (error) {
      notify(error.message || 'Could not update claim.');
    }
  }

  return (
    <div className="page narrow-page fade-in">
      <span className="eyebrow">YOUR CLAIMS</span>
      <h1 className="feature-title">
        The things
        <br />
        <em>you’re looking for.</em>
      </h1>

      <div className="feature-list">
        {claims.length === 0 && (
          <Empty
            title="No claims yet"
            text="When you recognize a found item, your claim history will live here."
          />
        )}
        {claims.map((claim) => (
          <div className="feature-row" key={claim._id}>
            <div>
              <span className={`type-pill ${claim.status}`}>{claim.status}</span>
              <h3>{claim.item?.title || 'Item claim'}</h3>
              <p>{claim.description}</p>
              <small>Owner: {claim.owner?.name || 'Campus member'}</small>
            </div>
            <ShieldCheck size={20} className="muted" />
          </div>
        ))}
      </div>

      {incomingClaims.length > 0 && (
        <>
          <div className="section-heading">
            <div>
              <span className="eyebrow">REVIEW REQUESTS</span>
              <h3>Claims on items you found</h3>
            </div>
          </div>
          <div className="feature-list">
            {incomingClaims.map((claim) => (
              <div className="feature-row" key={claim._id}>
                <div>
                  <span className={`type-pill ${claim.status}`}>{claim.status}</span>
                  <h3>{claim.itemTitle || claim.item?.title || 'Found item'}</h3>
                  <p>{claim.description}</p>
                  {claim.verificationAnswer && (
                    <small>
                      Verification clue: <strong>{claim.verificationAnswer}</strong>
                    </small>
                  )}
                </div>
                {claim.status === 'pending' && (
                  <div className="row-actions">
                    <button
                      className="small-btn"
                      onClick={() => reviewClaim(claim._id, 'approved')}
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      className="small-btn danger"
                      onClick={() => reviewClaim(claim._id, 'rejected')}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function RealRewards({ request, notify, user }) {
  const [leaderboard, setLeaderboard] = useState([]);
  const points = user.rewardPoints || 0;

  useEffect(() => {
    request('/rewards/leaderboard')
      .then((result) => setLeaderboard(result.data?.leaderboard || result.data || []))
      .catch((error) => notify(error.message));
  }, [request, notify]);

  const milestones = [
    { icon: <Sparkles />, title: 'First Finder', text: 'Join Foundly & start helping', done: true },
    { icon: <HeartHandshake />, title: 'Campus Helper', text: 'Reach 50 points', done: points >= 50, progress: Math.min(points * 2, 100) },
    { icon: <Trophy />, title: 'Recovery Expert', text: 'Reach 200 points', done: points >= 200, progress: Math.min(points / 2, 100) },
    { icon: <Gift />, title: 'Top Contributor', text: 'Reach 500 points', done: points >= 500, progress: Math.min(points / 5, 100) },
  ];

  return (
    <div className="page fade-in">
      <div className="rewards-head">
        <div>
          <span className="eyebrow">THE ROLL OF HONOR</span>
          <h1>
            Good looks
            <br />
            <em>good on you.</em>
          </h1>
          <p>Every small act makes campus feel more like a community.</p>
        </div>
        <div className="points-orbit">
          <div>
            <span>YOUR SCORE</span>
            <strong>{points}</strong>
            <small>points</small>
          </div>
        </div>
      </div>

      <div className="reward-stats">
        <div>
          <Zap size={18} />
          <strong>+10</strong>
          <span>for reporting a find</span>
        </div>
        <div>
          <HeartHandshake size={18} />
          <strong>+50</strong>
          <span>for a successful return</span>
        </div>
        <div>
          <Trophy size={18} />
          <strong>#{leaderboard.findIndex((u) => u._id === (user.id || user._id)) + 1 || '—'}</strong>
          <span>your campus rank</span>
        </div>
      </div>

      <div className="feature-columns" style={{ marginTop: 28 }}>
        <div>
          <div className="section-heading">
            <div>
              <span className="eyebrow">MILESTONES</span>
              <h3>Badges in progress</h3>
            </div>
          </div>
          <div className="badges">
            {milestones.map((m) => (
              <div className={`badge-card ${m.done ? 'done' : ''}`} key={m.title}>
                <div className="badge-icon">{m.icon}</div>
                <div>
                  <h3>
                    {m.title}
                    {m.done && <Check size={15} />}
                  </h3>
                  <p>{m.text}</p>
                  {!m.done && (
                    <div className="progress">
                      <i style={{ width: `${m.progress || 0}%` }} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="section-heading">
            <div>
              <span className="eyebrow">COMMUNITY LEADERS</span>
              <h3>Top campus helpers</h3>
            </div>
          </div>
          <div className="feature-list compact">
            {leaderboard.length === 0 && (
              <Empty title="Leaderboard loading" text="Top campus contributors appear here." />
            )}
            {leaderboard.slice(0, 6).map((member, index) => (
              <div className="feature-row" key={member._id || index}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="rank">{index + 1}</span>
                  <div>
                    <h3 style={{ margin: 0 }}>{member.name || 'Campus member'}</h3>
                    <small>{member.department || 'Campus community'}</small>
                  </div>
                </div>
                <strong className="points-plus">{member.rewardPoints || 0} pts</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboard({ request, notify }) {
  const [stats, setStats] = useState(null);
  const [tab, setTab] = useState('overview');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    request('/admin/stats')
      .then((result) => setStats(result.data))
      .catch((error) => notify(error.message));
  }, [request, notify]);

  useEffect(() => {
    if (tab === 'overview') return;
    const path =
      tab === 'users'
        ? '/admin/users'
        : tab === 'items'
        ? '/admin/items'
        : '/admin/claims';
    request(path)
      .then((result) => setRows(result.data?.[tab] || []))
      .catch((error) => notify(error.message));
  }, [tab, request, notify]);

  async function moderate(id, status) {
    try {
      await request(`/admin/claims/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      notify(`Claim ${status}`);
      setRows((current) => current.filter((row) => row._id !== id));
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <div className="page fade-in">
      <span className="eyebrow">OPERATIONS</span>
      <h1 className="feature-title">
        Keep campus
        <br />
        <em>moving safely.</em>
      </h1>
      <div className="admin-tabs">
        {['overview', 'users', 'items', 'claims'].map((name) => (
          <button
            className={tab === name ? 'selected' : ''}
            key={name}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>

      {tab === 'overview' && stats && (
        <div className="admin-stats">
          <Stat icon={<Users />} label="Members" value={stats.totalUsers} />
          <Stat icon={<Zap />} label="Open items" value={stats.openItems} />
          <Stat icon={<Check />} label="Resolved" value={stats.resolvedItems} />
          <Stat
            icon={<Trophy />}
            label="Resolution rate"
            value={`${stats.resolutionRate}%`}
          />
        </div>
      )}

      {tab !== 'overview' && (
        <div className="feature-list">
          {rows.map((row) => (
            <div className="feature-row" key={row._id}>
              <div>
                <h3>{row.name || row.title || row.item?.title || 'Record'}</h3>
                <p>
                  {row.email ||
                    row.description ||
                    row.status ||
                    row.category ||
                    'Active record'}
                </p>
              </div>
              {tab === 'claims' && row.status === 'pending' && (
                <div className="row-actions">
                  <button
                    className="small-btn"
                    onClick={() => moderate(row._id, 'approved')}
                  >
                    <Check size={15} /> Approve
                  </button>
                  <button
                    className="small-btn danger"
                    onClick={() => moderate(row._id, 'rejected')}
                  >
                    <Trash2 size={15} /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
          {rows.length === 0 && (
            <Empty
              title="Nothing here yet"
              text="New records will appear as the community uses Foundly."
            />
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="stat-card">
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Empty({ title, text }) {
  return (
    <div className="empty-state">
      <MessageCircle size={26} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

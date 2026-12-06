import { useState } from 'react';
import { ArrowRight, Compass, MapPin, ShieldCheck, Sparkles, Tag, X } from 'lucide-react';

export function ItemDetailModal({ item, onClose, onOpenClaim, formatDate }) {
  const [activeImg, setActiveImg] = useState(0);
  if (!item) return null;

  const images = Array.isArray(item.images) ? item.images : [];
  const ai = item.aiAnalysis || {};
  const tags = [
    ...(ai.brand ? [ai.brand] : []),
    ...(Array.isArray(ai.dominantColors) ? ai.dominantColors : []),
    ...(Array.isArray(ai.keywords) ? ai.keywords.slice(0, 4) : []),
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chat-head">
          <div>
            <span className={`type-pill ${item.type}`}>{item.type === 'found' ? 'Found item' : 'Lost item'}</span>
            <h3>{item.title}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close details">
            <X size={17} />
          </button>
        </div>

        <div className="detail-body">
          {images.length > 0 && (
            <div className="detail-gallery">
              <img
                src={images[activeImg]}
                alt={item.title}
                className="detail-main-img"
              />
              {images.length > 1 && (
                <div className="detail-thumbs">
                  {images.map((src, idx) => (
                    <button
                      key={src}
                      type="button"
                      className={`thumb-btn ${idx === activeImg ? 'active' : ''}`}
                      onClick={() => setActiveImg(idx)}
                    >
                      <img src={src} alt={`${item.title} ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="detail-meta-row">
            <span><Tag size={14} /> {item.category || 'Other'}</span>
            <span><MapPin size={14} /> {item.location?.name || 'Campus'}</span>
            <span><Compass size={14} /> {formatDate(item.dateOccurred)}</span>
          </div>

          <p className="detail-desc">{item.description}</p>

          {ai.description && ai.description !== 'Could not analyze image' && (
            <div className="ai-insight-box">
              <span className="eyebrow"><Sparkles size={12} /> Gemini Vision Insight</span>
              <p>{ai.description}</p>
            </div>
          )}

          {tags.length > 0 && (
            <div className="ai-tag-list">
              {tags.map((tag, i) => (
                <span key={`${tag}-${i}`} className="ai-tag">#{tag}</span>
              ))}
            </div>
          )}
        </div>

        <div className="detail-footer">
          <button className="back-btn" onClick={onClose}>Close</button>
          {item.type === 'found' && (
            <button className="primary-btn" onClick={() => onOpenClaim(item)}>
              This is mine <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ClaimModal({ item, request, notify, onClose }) {
  const [description, setDescription] = useState('');
  const [verificationAnswer, setVerificationAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!description.trim() || !verificationAnswer.trim()) return;
    setSubmitting(true);
    try {
      await request('/claims', {
        method: 'POST',
        body: JSON.stringify({
          itemId: item._id,
          description: description.trim(),
          verificationAnswer: verificationAnswer.trim(),
        }),
      });
      notify('Claim sent. The finder will review your verification details.');
      onClose();
    } catch (error) {
      notify(error.message || 'Could not send your claim. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="detail-modal claim-modal" onClick={(e) => e.stopPropagation()}>
        <div className="chat-head">
          <div>
            <span className="eyebrow">OWNERSHIP VERIFICATION</span>
            <h3>Claim "{item.title}"</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close claim modal">
            <X size={17} />
          </button>
        </div>

        <form className="claim-form" onSubmit={handleSubmit}>
          <label>
            Why do you believe this item is yours?
            <textarea
              required
              rows="3"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe where and when you lost it, or any identifying context..."
            />
          </label>
          <label>
            Unique verification detail (only the owner would know)
            <input
              required
              value={verificationAnswer}
              onChange={(e) => setVerificationAnswer(e.target.value)}
              placeholder="e.g., Lockscreen wallpaper, sticker inside, initials, serial digits..."
            />
          </label>
          <p className="privacy-note">
            <ShieldCheck size={14} /> Your verification answer is only shared with the finder.
          </p>
          <div className="detail-footer">
            <button type="button" className="back-btn" onClick={onClose}>Cancel</button>
            <button className="primary-btn" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit claim'} <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

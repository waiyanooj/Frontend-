import { useEffect, useRef, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import useMemberPhoto from './useMemberPhoto';
import { getInitials } from '../utils/memberHelpers';
import { shareSlipImage } from '../../../utils/shareSlipImage';

function toIsoDateOrDash(value) {
  if (!value) return '—';
  const raw = String(value).trim();
  const isoMatch = raw.match(/^\d{4}-\d{2}-\d{2}/);
  if (isoMatch) return isoMatch[0];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toISOString().slice(0, 10);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageForCanvas(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawGymLogoCanvas(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#b4f45e';
  drawRoundedRect(ctx, x, y + 6, 12, 34, 4);
  ctx.fill();
  drawRoundedRect(ctx, x + 15, y + 11, 7, 24, 3);
  ctx.fill();
  drawRoundedRect(ctx, x + 46, y + 11, 7, 24, 3);
  ctx.fill();
  drawRoundedRect(ctx, x + 56, y + 6, 12, 34, 4);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  drawRoundedRect(ctx, x + 22, y + 19, 24, 8, 3);
  ctx.fill();
  ctx.restore();
}

async function buildMembershipCardPngBlob({
  name,
  phone,
  memberCode,
  joinedDate,
  photoUrl,
}) {
  const width = 960;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Dark gym-card base
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0d0e12');
  bg.addColorStop(0.58, '#14151b');
  bg.addColorStop(1, '#260b12');
  drawRoundedRect(ctx, 0, 0, width, height, 30);
  ctx.fillStyle = bg;
  ctx.fill();

  // Angled crimson accents (inspired by gym card mockup)
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 244, 94, 0.72)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(745, 54);
  ctx.lineTo(805, 18);
  ctx.moveTo(782, 54);
  ctx.lineTo(842, 18);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(760, 542);
  ctx.lineTo(820, 506);
  ctx.moveTo(797, 542);
  ctx.lineTo(857, 506);
  ctx.stroke();

  drawRoundedRect(ctx, 2, 2, width - 4, height - 4, 29);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Logo + Brand
  drawGymLogoCanvas(ctx, 44, 38);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('IRONPULSE GYM', 128, 66);

  ctx.fillStyle = '#c8fa87';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL MEMBER PASS', 130, 88);

  // Member photo + name/phone
  const avatarX = 48;
  const avatarY = 148;
  const avatarSize = 136;
  const img = await loadImageForCanvas(photoUrl);

  ctx.save();
  drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 22);
  ctx.clip();
  if (img) {
    ctx.drawImage(img, avatarX, avatarY, avatarSize, avatarSize);
  } else {
    ctx.fillStyle = '#1f222b';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      getInitials(name),
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2
    );
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 22);
  ctx.strokeStyle = 'rgba(180, 244, 94, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(name, 212, 204);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(phone, 212, 252);

  // Red divider line
  ctx.fillStyle = '#b4f45e';
  ctx.fillRect(212, 276, 360, 4);

  // Bottom 2 fields: Member Code & Joined Date
  const boxes = [
    { label: 'MEMBER CODE', value: memberCode, x: 48, y: 342 },
    { label: 'JOINED DATE', value: joinedDate, x: 504, y: 342 },
  ];

  boxes.forEach((b) => {
    drawRoundedRect(ctx, b.x, b.y, 408, 138, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#c8fa87';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(b.label, b.x + 24, b.y + 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(b.value, b.x + 24, b.y + 98);
  });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), 'image/png');
  });
}

export default function MemberCardModal({ member, onClose }) {
  const memberPhoto = useMemberPhoto(member);
  const [shareOpen, setShareOpen] = useState(false);
  const [sharingApp, setSharingApp] = useState('');
  const [shareFeedback, setShareFeedback] = useState('');
  const shareWrapRef = useRef(null);

  useEffect(() => {
    if (!shareOpen) return;
    function handleOutsideClick(e) {
      if (shareWrapRef.current && !shareWrapRef.current.contains(e.target)) {
        setShareOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [shareOpen]);

  if (!member) return null;

  const memberCode = member.member_code || member.member_id || member.id || '—';
  const memberName = member.full_name || '—';
  const memberPhone = member.phone || '—';
  const joinedDate = toIsoDateOrDash(member.joined_on || member.joined_at);

  function handlePrintCard() {
    setShareOpen(false);
    setShareFeedback('');

    const cardEl = document.querySelector('.member-card-print');
    if (!cardEl) {
      window.print?.();
      return;
    }

    const printWidth = 960;
    const printHeight = 640;
    const printLeft = Math.max(0, Math.round((window.screen.availWidth - printWidth) / 2));
    const printTop = Math.max(0, Math.round((window.screen.availHeight - printHeight) / 2));
    const printWin = window.open(
      '',
      '_blank',
      `width=${printWidth},height=${printHeight},left=${printLeft},top=${printTop}`
    );
    if (!printWin) {
      window.print?.();
      return;
    }

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join('\n');

    printWin.document.open();
    printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Membership Card · ${memberCode}</title>
    ${styles}
    <style>
      @page {
        size: auto;
        margin: 12mm;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        min-height: 100vh;
        display: grid;
        place-items: center;
      }
      .print-card-wrap {
        width: 85.6mm;
        height: 54mm;
      }
    </style>
  </head>
  <body>
    <div class="print-card-wrap">${cardEl.outerHTML}</div>
    <script>
      window.onload = () => {
        setTimeout(() => {
          window.focus();
          window.print();
          window.close();
        }, 250);
      };
    </script>
  </body>
</html>`);
    printWin.document.close();
  }

  async function handleShareWithApp(app) {
    setSharingApp(app);
    setShareFeedback('');
    try {
      const blob = await buildMembershipCardPngBlob({
        name: memberName,
        phone: memberPhone,
        memberCode,
        joinedDate,
        photoUrl: memberPhoto,
      });

      const safeCode = String(memberCode).replace(/[^a-zA-Z0-9_-]/g, '_');
      const result = await shareSlipImage({
        blob,
        filename: `membership-card-${safeCode}.png`,
        title: `Membership Card - ${memberName} (${memberCode})`,
        app,
        emailTo: member.email || '',
        downloadFallback: true,
      });

      if (!result?.ok) {
        setShareFeedback('Could not generate card image.');
        return;
      }

      setShareFeedback(
        result.copiedImage
          ? 'Card PNG copied to clipboard & downloaded. Paste in chat or attach.'
          : 'Card PNG downloaded. Attach it in your chat or email.'
      );
      setShareOpen(false);
    } catch {
      setShareFeedback('Failed to share membership card.');
    } finally {
      setSharingApp('');
    }
  }

  return (
    <Modal
      title="Membership Card"
      onClose={() => {
        setShareOpen(false);
        setShareFeedback('');
        onClose?.();
      }}
    >
      <div className="mlp-gym-card member-card-print">
        <div className="mlp-gym-card__top">
          <div className="mlp-gym-brand">
            <span className="mlp-gym-logo" aria-hidden="true">
              <svg viewBox="0 0 64 36" width="38" height="22" fill="none">
                <rect x="2" y="4" width="9" height="28" rx="3" fill="#b4f45e" />
                <rect x="13" y="9" width="5" height="18" rx="2" fill="#b4f45e" />
                <rect x="18" y="15" width="28" height="6" rx="2" fill="#f8fafc" />
                <rect x="46" y="9" width="5" height="18" rx="2" fill="#b4f45e" />
                <rect x="53" y="4" width="9" height="28" rx="3" fill="#b4f45e" />
              </svg>
            </span>
            <div>
              <strong>IRONPULSE GYM</strong>
              <span>MEMBER PASS</span>
            </div>
          </div>

          <div className="mlp-gym-slashes" aria-hidden="true">
            <span />
            <span />
          </div>
        </div>

        <div className="mlp-gym-card__body">
          <div className="mlp-gym-avatar">
            {memberPhoto ? (
              <img src={memberPhoto} alt={memberName} />
            ) : (
              <span>{getInitials(memberName)}</span>
            )}
          </div>

          <div className="mlp-gym-identity">
            <h3>{memberName}</h3>
            <p>{memberPhone}</p>
            <div className="mlp-gym-rule" />
          </div>
        </div>

        <div className="mlp-gym-card__footer">
          <div className="mlp-gym-field">
            <span>Member Code</span>
            <strong>{memberCode}</strong>
          </div>
          <div className="mlp-gym-field">
            <span>Joined Date</span>
            <strong>{joinedDate}</strong>
          </div>
        </div>
      </div>

      <p className="muted">
        {member.plan_name && member.plan_name !== '—' ? member.plan_name : 'No plan'}
        {' · '}{member.subscription_code || member.subscription_id || 'No subscription'}
      </p>

      {shareFeedback && (
        <div className="mlp-feedback" role="status">
          {shareFeedback}
        </div>
      )}

      <div className="form-actions mlp-card-footer-actions">
        <div className="mlp-share-anchor" ref={shareWrapRef}>
          {shareOpen && (
            <div
              className="mlp-share-popover"
              role="menu"
              aria-label="Share membership card"
            >
              <button
                type="button"
                className="mlp-share-icon-btn is-viber"
                disabled={Boolean(sharingApp)}
                onClick={() => handleShareWithApp('viber')}
                title="Share via Viber"
                aria-label="Share via Viber"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M19.5 3.5C17.4 1.8 14.4 1 11.7 1.1 7.2 1.3 3.4 4.4 2.7 8.8c-.5 3.1.5 6.1 2.5 8.1l-.4 3.6c-.1.6.5 1.1 1.1.8l3.5-1.5c1.5.5 3.1.7 4.7.5 4.9-.5 8.8-4.4 9.2-9.3.3-2.9-.8-5.7-2.8-7.5zm-1.6 12.6c-.5 1.1-1.6 2-2.8 2.4-.7.2-1.4.1-2.1-.2-2.8-1.1-5.1-3.4-6.2-6.2-.3-.7-.4-1.4-.2-2.1.4-1.2 1.3-2.3 2.4-2.8.4-.2.9-.1 1.2.2l1.3 1.8c.3.4.3.9 0 1.3l-.7.9c-.2.2-.2.6 0 .8.8 1.2 1.8 2.2 3 3 .2.2.6.2.8 0l.9-.7c.4-.3.9-.3 1.3 0l1.8 1.3c.3.3.4.8.2 1.2z" />
                </svg>
              </button>

              <button
                type="button"
                className="mlp-share-icon-btn is-telegram"
                disabled={Boolean(sharingApp)}
                onClick={() => handleShareWithApp('telegram')}
                title="Share via Telegram"
                aria-label="Share via Telegram"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M21.4 3.6a1 1 0 0 0-1-.1L2.9 10.3a1 1 0 0 0 .1 1.9l4.2 1.3 1.6 5.1a1 1 0 0 0 1.7.4l2.4-2.5 4.8 3.5a1 1 0 0 0 1.6-.6L22 4.6a1 1 0 0 0-.6-1zM9.4 13.8l8.8-6.4-6.7 7.9-.3 3.1-1.8-4.6z" />
                </svg>
              </button>

              <button
                type="button"
                className="mlp-share-icon-btn is-email"
                disabled={Boolean(sharingApp)}
                onClick={() => handleShareWithApp('email')}
                title="Share via Gmail"
                aria-label="Share via Gmail"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm0 2v.4l8 5 8-5V8H4zm16 8v-5.4l-7.4 4.6a1 1 0 0 1-1.1 0L4 10.6V16h16z" />
                </svg>
              </button>
            </div>
          )}

          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setShareFeedback('');
              setShareOpen((prev) => !prev);
            }}
          >
            {sharingApp ? 'Preparing…' : 'Share'}
          </button>
        </div>

        <button
          type="button"
          className="button primary"
          onClick={handlePrintCard}
        >
          Print Card
        </button>
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import { getInitials } from '../utils/memberHelpers';

export default function MemberCardModal({ member, onClose }) {
  const [shareFeedback, setShareFeedback] = useState('');

  if (!member) return null;

  const memberCode = member.member_code || member.member_id || member.id;
  const joinedLabel =
    member.joined_on ||
    (member.joined_at ? String(member.joined_at).slice(0, 10) : '—');
  const expiryLabel =
    member.expiry_date ||
    (member.end_date ? String(member.end_date).slice(0, 10) : '—');

  function handlePrintCard() {
    setShareFeedback('');
    window.print?.();
  }

  async function handleShareCard() {
    const summaryText = [
      `Member Code: ${memberCode}`,
      `Name: ${member.full_name || '—'}`,
      `Phone: ${member.phone || '—'}`,
      `Joined Date: ${joinedLabel}`,
      member.subscription_id ? `Subscription ID: ${member.subscription_id}` : null,
      member.plan_name && member.plan_name !== '—'
        ? `Plan: ${member.plan_name}`
        : null,
      expiryLabel !== '—' ? `Subscription End Date: ${expiryLabel}` : null,
      `Status: ${member.status || 'active'}`,
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Member Card · ${memberCode || member.full_name}`,
          text: summaryText,
        });
        setShareFeedback('Shared member card.');
        return;
      }
    } catch {
      // fall back to clipboard copy
    }

    try {
      await navigator.clipboard?.writeText(summaryText);
      setShareFeedback('Copied member details to clipboard.');
    } catch {
      setShareFeedback(summaryText);
    }
  }

  return (
    <Modal
      title="Member Profile &amp; Card"
      onClose={() => {
        setShareFeedback('');
        onClose?.();
      }}
    >
      <div className="mlp-card-preview member-card-print">
        <div className="mlp-card-top">
          <div className="mlp-card-avatar">
            {member.image ? (
              <img src={member.image} alt={member.full_name || 'Member'} />
            ) : (
              <span>{getInitials(member.full_name)}</span>
            )}
          </div>
          <div>
            <span className="mlp-card-code">{memberCode || '—'}</span>
            <h3>{member.full_name || '—'}</h3>
            <Badge>{member.status || 'active'}</Badge>
          </div>
        </div>

        <dl className="detail-list">
          <div>
            <dt>Joined Date</dt>
            <dd>{joinedLabel}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{member.phone || '—'}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{member.email || '—'}</dd>
          </div>
          <div>
            <dt>Subscription ID</dt>
            <dd>{member.subscription_id || 'No subscription'}</dd>
          </div>
          <div>
            <dt>Plan</dt>
            <dd>{member.plan_name && member.plan_name !== '—' ? member.plan_name : 'No plan'}</dd>
          </div>
          <div>
            <dt>Subscription End Date</dt>
            <dd>{expiryLabel}</dd>
          </div>
        </dl>
      </div>

      {shareFeedback && (
        <div className="mlp-feedback" role="status">
          {shareFeedback}
        </div>
      )}

      <div className="form-actions">
        <button
          type="button"
          className="button secondary"
          onClick={handleShareCard}
        >
          Share
        </button>
        <button
          type="button"
          className="button primary"
          onClick={handlePrintCard}
        >
          Print
        </button>
      </div>
    </Modal>
  );
}
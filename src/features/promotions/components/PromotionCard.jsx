import Button from '../../../components/ui/Button';
import {
  normalizeApplicableTo,
  normalizeDescriptionJson,
} from '../api/promotionsApi';

const TARGET_META = {
  membership: { label: 'Membership', badgeClass: 'green' },
  daily_pass: { label: 'Daily Pass', badgeClass: 'green' },
  both: { label: 'Both Plans', badgeClass: 'amber' },
};

function formatBenefitValue(promo) {
  const type = promo.benefit_type || promo.benefitType || 'discount_percent';

  if (type === 'discount_amount') {
    const amount = Number(promo.discount_amount ?? promo.discountAmount ?? 0);
    return {
      value: Number.isNaN(amount) ? '0' : amount.toLocaleString(),
      unit: 'MMK off',
    };
  }

  if (type === 'bonus_days') {
    const days = Number(promo.bonus_days ?? promo.bonusDays ?? 0);
    return {
      value: Number.isNaN(days) ? '0' : `+${days}`,
      unit: days === 1 ? 'bonus day' : 'bonus days',
    };
  }

  const percent = Number(promo.discount_percent ?? promo.discountPercent ?? 0);
  return {
    value: Number.isNaN(percent) ? '0%' : `${percent}%`,
    unit: 'discount',
  };
}

export default function PromotionCard({
  promotion,
  cardId,
  isFocused = false,
  effectiveStatus = 'active',
  canManage = false,
  onAnnounce,
  onEdit,
  onBuy,
}) {
  if (!promotion) return null;

  const promoId = promotion.promotion_id ?? promotion.id;
  const applicableTo = normalizeApplicableTo(
    promotion.applicable_to ?? promotion.applicableTo
  );
  const targetInfo = TARGET_META[applicableTo] || TARGET_META.membership;

  const isAnnounced = Boolean(promotion.announced);
  const isFeatured = Boolean(promotion.featured || promotion.is_featured);
  const statusLabel = String(
    effectiveStatus || promotion.status || 'active'
  ).toLowerCase();
  const isExpired = statusLabel === 'expired';

  const benefit = formatBenefitValue(promotion);
  const startDate = String(
    promotion.start_date || promotion.startDate || ''
  ).slice(0, 10);
  const endDate = String(promotion.end_date || promotion.endDate || '').slice(
    0,
    10
  );

  const maxUses = promotion.max_uses ?? promotion.maxUses;
  const usedCount = Number(promotion.used_count ?? promotion.usedCount ?? 0);
  const descriptionItems = normalizeDescriptionJson(promotion.description) || [];

  return (
    <article
      id={cardId}
      tabIndex={isFocused ? -1 : undefined}
      className={`pl-card${isFeatured ? ' featured' : ''}${
        isFocused ? ' is-promotion-focused' : ''
      }`}
    >
      <div className="pl-card__top">
        <span className="eyebrow pl-card__eyebrow">{promotion.code}</span>

        <div className="pl-card__badges">
          <span className={`badge ${targetInfo.badgeClass}`}>
            {targetInfo.label}
          </span>
          {canManage && isAnnounced && (
            <span className="badge green">Announced</span>
          )}
        </div>
      </div>

      <h3 className="pl-card__title">{promotion.title}</h3>

      <p className="pl-card__duration">
        {startDate || '—'} → {endDate || '—'}
      </p>

      <div className="pl-card__price">
        <strong>{benefit.value}</strong>
        <span>{benefit.unit}</span>
      </div>

      <p className="pl-card__fee">
        Usage: {maxUses ? `${usedCount} / ${maxUses} uses` : `${usedCount} used`}
      </p>

      {descriptionItems.length > 0 && (
        <ul className="pl-benefits">
          {descriptionItems.map((line, index) => (
            <li key={`${promoId}-desc-${index}`}>{line}</li>
          ))}
        </ul>
      )}

      <div className="pl-card__actions" style={{ marginTop: 18 }}>
        {canManage ? (
          <>
            {!isAnnounced && !isExpired && (
              <Button
                variant="primary"
                className="pl-btn--announce"
                onClick={() => onAnnounce && onAnnounce(promoId)}
              >
                Announce
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={isExpired}
              onClick={() => onEdit && onEdit(promotion)}
            >
              Edit
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            fullWidth
            disabled={isExpired}
            onClick={() => onBuy && onBuy(promotion)}
          >
            Buy &amp; Register
          </Button>
        )}
      </div>
    </article>
  );
}
import Button from '../../../components/ui/Button';

function normalizeItemList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item).trim()).filter(Boolean);
        }
      } catch {
        // JSON string မဟုတ်ရင် comma ခွဲပြီး ဖတ်မယ်
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export default function PlanCard({
  plan,
  unitLabel = 'Months',
  isDailyPass = false,
  canManage = false,
  onEdit,
  onRequestDelete,
  onAnnounce,
  onBuy
}) {
  if (!plan) return null;

  const tierLabel = plan.tier || 'Standard';
  const isFeatured =
    tierLabel.toLowerCase().includes('premium') ||
    tierLabel.toLowerCase().includes('vip');

  const items = normalizeItemList(
    isDailyPass ? plan.facilities : (plan.benefits ?? plan.facilities)
  );

  const safePrice = Number(plan.price ?? 0);
  const formattedPrice = Number.isNaN(safePrice) ? '0' : safePrice.toLocaleString();
  const safeFee = Number(plan.registrationFee ?? 0);
  const formattedFee = Number.isNaN(safeFee) ? '0' : safeFee.toLocaleString();
  const cardId = plan.id ?? plan.dailyPassId ?? 'plan';

  return (
    <article className={isFeatured ? 'pl-card featured' : 'pl-card'}>
      <div className="pl-card__top">
        <span className="eyebrow pl-card__eyebrow">{tierLabel}</span>

        {canManage && (
          <div className="pl-card__badges">
            <span className={`badge ${plan.announced ? 'green' : 'amber'}`}>
              {plan.announced ? 'Announced' : 'Draft'}
            </span>
            <span className={`badge ${plan.status === 'active' ? 'green' : 'red'}`}>
              {plan.status || 'active'}
            </span>
          </div>
        )}
      </div>

      <h3 className="pl-card__title">
        {isDailyPass ? `${tierLabel} Pass` : plan.name}
      </h3>

      {!isDailyPass && (
        <p className="pl-card__duration">
          {plan.duration} {unitLabel}
        </p>
      )}

      <div className="pl-card__price">
        <strong>{formattedPrice}</strong>
        <span>{plan.currency || 'MMK'}</span>
      </div>

      {!isDailyPass && (
        <p className="pl-card__fee">
          Registration fee:{' '}
          {safeFee > 0 ? `${formattedFee} ${plan.currency || 'MMK'}` : 'Free'}
        </p>
      )}

      <ul className="pl-benefits">
        {items.map((item, index) => (
          <li key={`${cardId}-item-${index}`}>{item}</li>
        ))}
      </ul>

      {canManage ? (
        <div className="pl-card__actions">
          {!plan.announced && (
            <Button
              variant="primary"
              className="pl-btn--announce"
              onClick={() => onAnnounce && onAnnounce(cardId)}
            >
              Announce
            </Button>
          )}
          <Button variant="secondary" onClick={() => onEdit && onEdit(plan)}>
            Edit
          </Button>
          <Button
            variant="secondary"
            className="pl-btn--danger"
            onClick={() => onRequestDelete && onRequestDelete(plan)}
          >
            Delete
          </Button>
        </div>
      ) : (
        <div className="pl-card__actions">
          <Button
            variant="primary"
            fullWidth
            onClick={() => onBuy && onBuy(plan)}
          >
            {isDailyPass ? 'Buy & Invoice' : 'Buy & Register'}
          </Button>
        </div>
      )}
    </article>
  );
}
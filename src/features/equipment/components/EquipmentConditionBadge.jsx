import { conditionMeta } from '../utils/equipmentConstants.js';

export default function EquipmentConditionBadge({ value }) {
  const { label, tone } = conditionMeta(value);
  return <span className={`badge ${tone}`}>{label}</span>;
}
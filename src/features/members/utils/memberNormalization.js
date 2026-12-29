export function memberNameError(value) {
  const input = String(value ?? '');
  if (!input.trim()) return 'Full name is required and cannot be blank or spaces only.';
  if (/[\p{Cc}\p{Cs}]/u.test(input)) return 'Full name cannot contain control characters.';
  if (!/\p{L}/u.test(input)) return 'Full name must contain at least one letter.';
  if ([...input.trim()].length > 120) return 'Full name cannot exceed 120 characters.';
  return '';
}

export function normalizeMember(member) {
  if (!member || typeof member !== 'object') return member;

  return {
    ...member,
    memberId: member.memberId ?? member.member_id ?? member.id,
    memberCode: member.memberCode ?? member.member_code ?? '',
    fullName: member.fullName ?? member.full_name ?? '',
    phone: member.phone ?? '',
    status: member.status ?? '',
  };
}

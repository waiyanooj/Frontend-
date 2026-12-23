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

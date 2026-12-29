import useMemberPhoto from './useMemberPhoto';
import { getInitials } from '../utils/memberHelpers';

export default function MemberAvatar({ member, className = 'avatar' }) {
  const url = useMemberPhoto(member);
  return url ? <img src={url} alt="" className={className} /> :
    <span className="avatar">{getInitials(member.full_name)}</span>;
}


import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attendanceApi } from '../api/attendanceApi';

function MemberLookup({ onMemberSelect, withAccessToken }) {
  const [query, setQuery] = useState('');
  const search = query.trim();
  const memberSearch = useQuery({
    queryKey: ['attendance', 'member-search', search],
    enabled: search.length >= 2 && typeof withAccessToken === 'function',
    queryFn: ({ signal }) => attendanceApi.getMembers({ search, withAccessToken, signal }),
    gcTime: 0,
  });
  const members = Array.isArray(memberSearch.data?.data) ? memberSearch.data.data : [];
  const loading = memberSearch.isFetching;
  const error = memberSearch.error?.message;

  return (
    <div className="member-lookup-modern">
      <label htmlFor="attendance-member-search">
        Find a member
      </label>

      <div className="member-search-box">
        <span className="member-search-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
        </span>

        <input
          id="attendance-member-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, member ID or phone number..."
          autoComplete="off"
        />

        {loading && <span className="member-search-loading" />}
      </div>

      <p className="member-search-hint">
        Enter at least 2 characters to search.
      </p>

      {error && (
        <div className="member-lookup-error" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && query.trim().length >= 2 &&
        members.length === 0 && (
          <div className="member-search-empty">
            No matching members found.
          </div>
        )}

      {members.length > 0 && (
        <div className="member-search-results">
          {members.map((member) => (
            <button
              key={member.memberId}
              type="button"
              className="member-search-result"
              onClick={() => onMemberSelect?.(member)}
            >
              <div className="member-result-avatar">
                {(member.fullName || 'MB')
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()}
              </div>

              <div className="member-result-info">
                <strong>{member.fullName}</strong>
                <span>
                  {member.memberCode || 'No member code'}
                  {' · '}
                  {member.phone || 'No phone'}
                </span>
              </div>

              <span
                className={`member-result-status ${
                  member.status === 'active' ? 'active' : 'inactive'
                }`}
              >
                {member.status || 'Unknown'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default MemberLookup;

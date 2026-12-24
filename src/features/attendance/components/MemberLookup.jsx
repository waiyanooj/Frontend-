
import { useEffect, useState } from 'react';
import { attendanceApi } from '../api/attendanceApi';

function MemberLookup({ onMemberSelect, withAccessToken }) {
  const [members, setMembers] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const search = query.trim();

    if (search.length < 2) {
      setMembers([]);
      setError('');
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function fetchMembers() {
      try {
        setLoading(true);
        setError('');

        const response = await attendanceApi.getMembers({
          search,
          withAccessToken,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setMembers(
            Array.isArray(response.data) ? response.data : [],
          );
        }
      } catch (err) {
        if (err.name !== 'AbortError' && !controller.signal.aborted) {
          setError(err.message || 'Failed to load members.');
          setMembers([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchMembers();

    return () => controller.abort();
  }, [query, withAccessToken]);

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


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

    const fetchMembers = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await attendanceApi.getMembers({
          search,
          withAccessToken,
          signal: controller.signal,
        });

        console.log('MEMBER API RESPONSE:', response);

        setMembers(
          Array.isArray(response.data) ? response.data : []
        );
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('MEMBER SEARCH ERROR:', err);

          setError(err.message || 'Failed to load members.');
          setMembers([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchMembers();

    return () => controller.abort();
  }, [query, withAccessToken]);

  return (
    <div className="member-lookup">
      <div className="member-lookup__header">
        <h3>Member Lookup</h3>
        <p>Search by member ID, name or phone number.</p>
      </div>

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search member..."
        className="member-lookup__input"
      />

      {query.trim().length < 2 && (
        <p>Enter at least 2 characters to search.</p>
      )}

      {loading && <p>Loading members...</p>}

      {error && (
        <p className="member-lookup__error">{error}</p>
      )}

      {!loading && !error && query.trim().length >= 2 &&
        members.length === 0 && (
          <p>No members found.</p>
        )}

      {!loading && !error && (
        <div className="member-lookup__list">
          {members.map((member) => (
            <button
              key={member.memberId}
              type="button"
              className="member-lookup__item"
              onClick={() => onMemberSelect?.(member)}
            >
              <div>
                <strong>{member.fullName}</strong>
                <p>{member.memberCode}</p>
                <small>{member.phone}</small>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default MemberLookup;

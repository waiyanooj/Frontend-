
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import PageHeader from '../../../components/common/PageHeader';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import MemberLookup from '../components/MemberLookup';
import { attendanceApi } from '../api/attendanceApi';
import './checkIn.css';

export default function CheckInPage() {
  const { withAccessToken } = useAuth();

  const [selectedMember, setSelectedMember] = useState(null);
  const [attendances, setAttendances] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Load attendance records from backend
  const loadAttendances = useCallback(async (signal) => {
    try {
      setLoading(true);
      setError('');

      const response = await attendanceApi.listAttendances({
        withAccessToken,
        page: 1,
        limit: 100,
        signal,
      });

      setAttendances(response.data || []);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Failed to load attendance.');
      }
    } finally {
      setLoading(false);
    }
  }, [withAccessToken]);

  useEffect(() => {
    const controller = new AbortController();

    loadAttendances(controller.signal);

    return () => controller.abort();
  }, [loadAttendances]);

  // Find selected member's open attendance
  const open = selectedMember
    ? attendances.find(
        (a) =>
          Number(a.memberId) === Number(selectedMember.memberId) &&
          !a.checkOutAt
      )
    : null;

  // Currently checked-in members
  const currentlyInside = attendances.filter(
    (a) => !a.checkOutAt
  );

  // Check-in
  async function checkIn() {
    if (!selectedMember || open || processing) return;

    try {
      setProcessing(true);
      setError('');
      setMessage('');

      await attendanceApi.checkIn(
        selectedMember.memberId,
        { withAccessToken }
      );

      setMessage(
        `${selectedMember.fullName} checked in successfully.`
      );

      await loadAttendances();
    } catch (err) {
      const failureMessage = err.message || 'Check-in failed.';
      await loadAttendances();
      setError(failureMessage);
    } finally {
      setProcessing(false);
    }
  }

  // Check-out
  async function checkOut(memberId) {
    if (!memberId || processing) return;

    try {
      setProcessing(true);
      setError('');
      setMessage('');

      await attendanceApi.checkOut(
        memberId,
        { withAccessToken }
      );

      setMessage('Member checked out successfully.');

      await loadAttendances();
    } catch (err) {
      const failureMessage = err.message || 'Check-out failed.';
      await loadAttendances();
      setError(failureMessage);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Check-in & attendance"
        description="A strong session starts with a warm welcome."
      />

      <div className="checkin-grid">

        {/* Member lookup */}
        <section className="panel checkin-panel">
          <span className="large-icon">
            <Icon name="attendance" size={32} />
          </span>

          <h2>Ready for the next rep?</h2>
          <p>Find a member by code, full name, or phone.</p>

          <MemberLookup
            withAccessToken={withAccessToken}
            onMemberSelect={(member) => {
              setSelectedMember(member);
              setMessage('');
              setError('');
            }}
          />

          {selectedMember && (
            <div className="eligibility">
              <h3>{selectedMember.fullName}</h3>

              <p>
                {selectedMember.memberCode} · {selectedMember.phone}
              </p>

              {open ? (
                <>
                  <Badge>Already checked in</Badge>

                  <p>This member has an open visit.</p>

                  <button
                    type="button"
                    className="button secondary full"
                    onClick={() =>
                      checkOut(selectedMember.memberId)
                    }
                    disabled={processing}
                  >
                    {processing
                      ? 'Processing...'
                      : 'Check out member'}
                  </button>
                </>
              ) : (
                <>
                  <Badge>
                    {selectedMember.status === 'active'
                      ? 'Member selected'
                      : 'Inactive member'}
                  </Badge>

                  <p>
                    Backend will verify the member's
                    subscription before check-in.
                  </p>

                  <button
                    type="button"
                    className="button primary full"
                    onClick={checkIn}
                    disabled={
                      processing ||
                      selectedMember.status !== 'active'
                    }
                  >
                    {processing
                      ? 'Processing...'
                      : 'Confirm check-in'}
                  </button>
                </>
              )}
            </div>
          )}

          {message && (
            <div className="success-message" role="status">
              {message}
            </div>
          )}

          {error && (
            <div className="member-lookup-error" role="alert">
              {error}
            </div>
          )}
        </section>

        {/* Currently inside */}
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>On the training floor</h2>
              <p>
                {currentlyInside.length} members currently checked in
              </p>
            </div>

            <Icon name="trainers" />
          </div>

          {loading && <p>Loading attendance...</p>}

          {!loading && currentlyInside.map((a) => (
            <div className="class-row" key={a.attendanceId}>
              <span className="avatar">
                {a.member?.fullName?.slice(0, 2) || 'MB'}
              </span>

              <div>
                <strong>
                  {a.member?.fullName || 'Member'}
                </strong>

                <p>
                  {a.member?.memberCode || ''}
                  {' · '}
                  {new Date(a.checkInAt).toLocaleTimeString(
                    'en-GB',
                    {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Yangon',
                    }
                  )}
                </p>
              </div>

              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  setSelectedMember({
                    memberId: a.memberId,
                    fullName: a.member?.fullName || 'Member',
                    memberCode: a.member?.memberCode || '',
                    status: a.member?.status || 'active',
                  });

                  checkOut(a.memberId);
                }}
                disabled={processing}
              >
                {processing ? 'Processing...' : 'Check Out'}
              </button>
            </div>
          ))}

          {!loading && currentlyInside.length === 0 && (
            <p>No members currently checked in.</p>
          )}
        </section>
      </div>

      {/* Visit history */}
      <section className="panel">
        <div className="panel-heading">
          <h2>Visit history</h2>
        </div>

        {loading ? (
          <p>Loading visit history...</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                </tr>
              </thead>

              <tbody>
                {attendances.map((a) => (
                  <tr key={a.attendanceId}>
                    <td>
                      {a.member?.fullName || 'Unknown member'}
                    </td>

                    <td>
                      {new Date(a.checkInAt).toLocaleString(
                        'en-GB',
                        { timeZone: 'Asia/Yangon' }
                      )}
                    </td>

                    <td>
                      {a.checkOutAt
                        ? new Date(a.checkOutAt).toLocaleString(
                            'en-GB',
                            { timeZone: 'Asia/Yangon' }
                          )
                        : 'In gym'}
                    </td>
                  </tr>
                ))}

                {attendances.length === 0 && (
                  <tr>
                    <td colSpan="3">
                      No attendance records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

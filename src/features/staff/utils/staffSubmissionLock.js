export function createStaffSubmissionLock() {
  let owner = null;

  function acquire() {
    if (owner !== null) return null;
    owner = {};
    return owner;
  }

  function release(token) {
    if (owner === token) owner = null;
  }

  function run(operation) {
    const token = acquire();
    if (!token) return null;
    try {
      return Promise.resolve(operation()).finally(() => release(token));
    } catch (error) {
      release(token);
      return Promise.reject(error);
    }
  }

  return { acquire, release, run };
}

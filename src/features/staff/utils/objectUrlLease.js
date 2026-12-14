export function createObjectUrlLease(URLImpl = URL) {
  let objectUrl = null;
  return {
    replace(value) {
      if (objectUrl) URLImpl.revokeObjectURL(objectUrl);
      objectUrl = URLImpl.createObjectURL(value);
      return objectUrl;
    },
    dispose() {
      if (!objectUrl) return;
      URLImpl.revokeObjectURL(objectUrl);
      objectUrl = null;
    },
  };
}

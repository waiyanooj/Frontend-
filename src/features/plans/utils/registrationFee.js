export function serializeRegistrationFee(registrationFee) {
  if (!Number.isSafeInteger(registrationFee) || registrationFee < 0) {
    throw new Error('Registration fee must be a non-negative whole number.');
  }
  return String(registrationFee);
}

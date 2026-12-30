export const checkoutMethods = [
  { id: 'cash', label: 'Cash', sub: 'Front desk cash settlement' },
  { id: 'mobile_banking', label: 'Mobile Banking', sub: 'KPay · WavePay · AyaPay' },
  { id: 'stripe', label: 'Card (Stripe)', sub: 'Pay securely by card with Stripe' },
];

export function validateCheckout(method = 'cash', mode = 'one_time') {
  if (mode === 'auto_recurring' && method === 'stripe') return;
  if (mode === 'one_time' && checkoutMethods.some(({ id }) => id === method)) return;
  if (mode !== 'one_time' && mode !== 'auto_recurring') {
    throw new Error('Choose a supported membership billing type.');
  }
  throw new Error(mode === 'auto_recurring'
    ? 'Auto-recurring membership payments require a Stripe card.'
    : 'Choose cash, mobile banking, or a Stripe card for a one-time payment.');
}

// The API accepts up to 100 KiB of JSON, including the data URL and other fields.
const MAX_PROOF_LENGTH = 90 * 1024;

export async function preparePaymentProof(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Select a JPEG, PNG or WebP payment slip.');
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Could not read the payment slip. Choose another image.');
  });
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const edge of [1600, 1200, 960, 720, 540]) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.7, 0.55]) {
        const url = canvas.toDataURL('image/jpeg', quality);
        if (url.startsWith('data:image/jpeg;base64,') && url.length <= MAX_PROOF_LENGTH) {
          return url;
        }
      }
    }
    throw new Error('This slip is too large. Crop the screenshot and try again.');
  } finally {
    image.close();
  }
}

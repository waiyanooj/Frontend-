export async function shareSlipImage({
  blob,
  filename = 'slip.png',
  title = 'Slip',
  app = 'viber', // 'viber' | 'telegram' | 'email'
  emailTo = '',
  downloadFallback = true,
}) {
  if (!blob) return { ok: false, mode: 'none', copiedImage: false };

  let copiedImage = false;
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard.write === 'function'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copiedImage = true;
    } catch {
      copiedImage = false;
    }
  }

  if (downloadFallback && typeof document !== 'undefined') {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  if (typeof window !== 'undefined') {
    if (app === 'viber') {
      window.location.href = 'viber://forward';
    } else if (app === 'telegram') {
      window.open('https://web.telegram.org/a/', '_blank', 'noopener,noreferrer');
    } else if (app === 'email') {
      const subject = encodeURIComponent(title);
      const to = encodeURIComponent(emailTo);
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}`;
      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    }
  }

  return { ok: true, mode: app, copiedImage };
}
export interface PickedContactInput {
  name: string;
  phone: string;
  email?: string;
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 20);
}

export function getCanonicalPhoneKey(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export async function hashPhoneNumber(raw: string): Promise<string> {
  const key = getCanonicalPhoneKey(raw);
  if (key.length < 3) {
    throw new Error('Please enter a valid phone number.');
  }
  const encoded = new TextEncoder().encode(`youchat_phone_v1:${key}`);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as unknown as {
    contacts?: { select?: (props: string[], opts?: { multiple?: boolean }) => Promise<unknown[]> };
  };
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

export async function pickPhoneContacts(): Promise<PickedContactInput[]> {
  const nav = navigator as unknown as {
    contacts?: {
      select?: (
        props: string[],
        opts?: { multiple?: boolean },
      ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
    };
  };
  if (!nav.contacts || typeof nav.contacts.select !== 'function') {
    throw new Error('Native phone contact picker is only supported on compatible mobile browsers.');
  }

  const selected = await nav.contacts.select(['name', 'tel', 'email'], { multiple: true });
  const results: PickedContactInput[] = [];

  for (const item of selected) {
    const rawTel = (item.tel || [])[0] || '';
    const digits = normalizePhoneDigits(rawTel);
    if (digits.length < 3) continue;
    const rawName = (item.name || [])[0] || rawTel;
    const rawEmail = (item.email || [])[0] || '';
    results.push({
      name: rawName.trim().slice(0, 80) || rawTel,
      phone: rawTel.trim().slice(0, 32),
      email: rawEmail.trim().slice(0, 120) || undefined,
    });
  }

  return results;
}

export function parseVCardFile(content: string): PickedContactInput[] {
  const unfolded = content.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const results: PickedContactInput[] = [];

  for (const card of cards.slice(0, 200)) {
    const lines = card.split(/\r?\n/);
    let name = '';
    let phone = '';
    let email = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const valPart = line.slice(colonIdx + 1).trim();
      if (!valPart) continue;

      if (keyPart === 'FN' || keyPart.startsWith('FN;')) {
        name = valPart;
      } else if (!name && (keyPart === 'N' || keyPart.startsWith('N;'))) {
        const parts = valPart.split(';').filter(Boolean);
        name = parts.reverse().join(' ').trim();
      } else if (!phone && (keyPart === 'TEL' || keyPart.startsWith('TEL;'))) {
        phone = valPart;
      } else if (!email && (keyPart === 'EMAIL' || keyPart.startsWith('EMAIL;'))) {
        email = valPart;
      }
    }

    const digits = normalizePhoneDigits(phone);
    if (digits.length >= 3) {
      results.push({
        name: (name || phone).slice(0, 80),
        phone: phone.slice(0, 32),
        email: email ? email.slice(0, 120) : undefined,
      });
    }
  }

  return results;
}

export function buildSmsHref(phone: string, body: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (!cleaned) return '#';
  return `sms:${cleaned}?body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppHref(phone: string, body: string): string {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '#';
  const withCountry = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(body)}`;
}

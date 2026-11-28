// Synchronized verbatim with firebase-blueprint.json TallyFormConfig & firestore.rules
export const TALLY_URL_MIN_LENGTH = 12;
export const TALLY_URL_MAX_LENGTH = 500;
export const TALLY_HTTPS_URL_PATTERN =
  /^https:\/\/[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:[0-9]{1,5})?(\/[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%]*)?$/;

export interface TallyUrlValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

/**
 * Strictly validates an external Tally form URL before saving.
 * Rejects empty, non-HTTPS, or malformed URLs with clear human-readable errors.
 */
export function validateTallyFormUrl(
  rawValue: string,
  fieldLabel: string
): TallyUrlValidationResult {
  const trimmed = rawValue.trim();

  if (trimmed.length === 0) {
    return {
      valid: false,
      normalized: '',
      error: `${fieldLabel} cannot be empty. Enter a valid HTTPS Tally form URL.`,
    };
  }

  if (trimmed.length > TALLY_URL_MAX_LENGTH) {
    return {
      valid: false,
      normalized: trimmed,
      error: `${fieldLabel} must not exceed ${TALLY_URL_MAX_LENGTH} characters.`,
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: `${fieldLabel} cannot contain spaces.`,
    };
  }

  if (!trimmed.toLowerCase().startsWith('https://')) {
    return {
      valid: false,
      normalized: trimmed,
      error: `${fieldLabel} must use HTTPS and begin with https://.`,
    };
  }

  // Normalize scheme to lowercase https:// if user typed HTTPS://
  const normalized = `https://${trimmed.slice(8)}`;

  if (normalized.length < TALLY_URL_MIN_LENGTH || !TALLY_HTTPS_URL_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: `${fieldLabel} is not a valid HTTPS web address (for example, https://tally.so/r/your-form).`,
    };
  }

  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol !== 'https:' ||
      !parsed.hostname ||
      !parsed.hostname.includes('.') ||
      parsed.hostname.startsWith('.') ||
      parsed.hostname.endsWith('.')
    ) {
      return {
        valid: false,
        normalized,
        error: `${fieldLabel} must include a valid domain name over HTTPS.`,
      };
    }
  } catch {
    return {
      valid: false,
      normalized,
      error: `${fieldLabel} is malformed. Please verify the full Tally URL.`,
    };
  }

  return { valid: true, normalized };
}

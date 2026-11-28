export const SCRIPTURE_TITLE_MAX_LENGTH = 140;
export const SCRIPTURE_VERSE_MAX_LENGTH = 1500;
export const SCRIPTURE_REFERENCE_MAX_LENGTH = 120;

export interface DailyScriptureInput {
  title: string;
  verse: string;
  reference: string;
}

export interface DailyScriptureValidationResult {
  valid: boolean;
  error?: string;
  normalized: DailyScriptureInput;
}

export function validateDailyScriptureInput(
  input: DailyScriptureInput
): DailyScriptureValidationResult {
  const title = input.title.trim();
  const verse = input.verse.trim();
  const reference = input.reference.trim();

  if (!title) {
    return {
      valid: false,
      error: 'Scripture title or theme is required.',
      normalized: { title, verse, reference },
    };
  }
  if (title.length > SCRIPTURE_TITLE_MAX_LENGTH) {
    return {
      valid: false,
      error: `Scripture title must not exceed ${SCRIPTURE_TITLE_MAX_LENGTH} characters.`,
      normalized: { title, verse, reference },
    };
  }

  if (!verse) {
    return {
      valid: false,
      error: 'Bible verse text is required.',
      normalized: { title, verse, reference },
    };
  }
  if (verse.length > SCRIPTURE_VERSE_MAX_LENGTH) {
    return {
      valid: false,
      error: `Bible verse must not exceed ${SCRIPTURE_VERSE_MAX_LENGTH} characters.`,
      normalized: { title, verse, reference },
    };
  }

  if (!reference) {
    return {
      valid: false,
      error: 'Scripture reference is required.',
      normalized: { title, verse, reference },
    };
  }
  if (reference.length > SCRIPTURE_REFERENCE_MAX_LENGTH) {
    return {
      valid: false,
      error: `Scripture reference must not exceed ${SCRIPTURE_REFERENCE_MAX_LENGTH} characters.`,
      normalized: { title, verse, reference },
    };
  }

  return {
    valid: true,
    normalized: { title, verse, reference },
  };
}

/**
 * Email syntax validation for the landing-page signup form.
 * Deliberately pragmatic, not a full RFC 5322 grammar — matches what mail
 * servers actually accept in practice while rejecting obviously malformed input.
 */
const EMAIL_SYNTAX_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export interface EmailSyntaxResult {
  syntaxValid: boolean;
  localPart: string | null;
  domain: string | null;
  errors: string[];
}

export function checkEmailSyntax(rawInput: string): EmailSyntaxResult {
  const email = (rawInput ?? "").trim();
  const errors: string[] = [];

  if (email.length === 0) errors.push("Email is empty");
  if (email.length > 254) errors.push("Email exceeds 254 characters");

  const syntaxValid = errors.length === 0 && EMAIL_SYNTAX_PATTERN.test(email);
  if (!syntaxValid && errors.length === 0) errors.push("Email does not match required syntax");

  const atIndex = email.lastIndexOf("@");
  const localPart = atIndex > 0 ? email.slice(0, atIndex) : null;
  const domain = atIndex > 0 ? email.slice(atIndex + 1).toLowerCase() : null;

  return { syntaxValid, localPart: syntaxValid ? localPart : null, domain: syntaxValid ? domain : null, errors };
}

export const AUTH_CONSTANTS = {
  /**
   * Cost factor for bcrypt hashing algorithm.
   * 10 rounds provides a secure balance between protection (~70ms) and server performance.
   */
  BCRYPT_SALT_ROUNDS: 10,

  /**
   * Minimum length for user passwords following modern NIST/OWASP recommendations.
   */
  MIN_PASSWORD_LENGTH: 8,

  /**
   * Validity duration for new user account activation tokens (in hours).
   */
  ACTIVATION_TOKEN_EXPIRATION_HOURS: 48,

  /**
   * Validity duration for password recovery tokens (in hours).
   */
  PASSWORD_RESET_TOKEN_EXPIRATION_HOURS: 2,

  /**
   * JWT algorithm explicitly configured.
   */
  JWT_ALGORITHM: 'HS256' as const,

  /**
   * Maximum number of consecutive failed login attempts before locking the account.
   * Configured to 3 attempts as requested by system security policies.
   */
  MAX_FAILED_LOGIN_ATTEMPTS: 3,

  /**
   * Maximum length accepted for a password. Prevents oversized payloads and
   * bcrypt truncation surprises (bcrypt only considers the first 72 bytes).
   */
  MAX_PASSWORD_LENGTH: 128,

  /**
   * Duration of the temporary account lock in minutes after exceeding failed attempts.
   */
  ACCOUNT_LOCK_DURATION_MINUTES: 15,
};

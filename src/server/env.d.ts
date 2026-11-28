declare global {
  interface Env {
    DB: D1Database;
    PHOTOS: R2Bucket;
    ASSETS: Fetcher;
    SUBMIT_LIMITER: RateLimit;
    LOGIN_LIMITER: RateLimit;
    UPLOAD_LIMITER: RateLimit;
    ENV: string;
    ADMIN_SETUP_KEY?: string;
    ADMIN_NOTIFY_EMAIL: string;
    SESSION_SECRET?: string;
    RESEND_API_KEY?: string;
    MAIL_FROM?: string;
    TURNSTILE_SITE_KEY: string;
    TURNSTILE_SECRET_KEY?: string;
    TURNSTILE_EXPECTED_HOST: string;
  }
}
export {};

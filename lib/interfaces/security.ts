export type SecurityHeader = { key: string; value: string };

export type ContentSecurityPolicyOptions = {
  nonce: string;
  /** Null in demo mode or without Firebase, where no Google origin is needed. */
  authOrigin: string | null;
  development: boolean;
};

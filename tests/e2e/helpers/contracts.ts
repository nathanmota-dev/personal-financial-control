export interface MarketResponse {
  status?: number;
  price?: number;
  invalid?: boolean;
}
export interface FinanceServer {
  url: string;
  directory: string;
  logs: () => string;
  market: (response: MarketResponse) => Promise<void>;
  /** Stops the server, runs the maintenance on its database and starts it again with the given variables. */
  restart: (environment: Record<string, string>, maintenance?: (databaseUrl: string) => void) => Promise<void>;
  close: () => Promise<void>;
}

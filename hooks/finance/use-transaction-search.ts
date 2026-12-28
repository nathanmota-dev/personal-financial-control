import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { readTransactionSearch, TRANSACTION_SEARCH_PARAM } from "@/lib/transaction-search";

const WRITE_DELAY_MS = 300;

/** The list answers at once in the browser. The address follows when the typing stops, so it can be reloaded or shared. */
export function useTransactionSearch() {
  const urlSearch = readTransactionSearch(useSearchParams().get(TRANSACTION_SEARCH_PARAM));
  const [search, setSearch] = useState(urlSearch);
  const lastInUrl = useRef(urlSearch);

  useEffect(() => {
    // Our own write comes back here too. Only another navigation may replace what is typed.
    if (urlSearch === lastInUrl.current) return;
    lastInUrl.current = urlSearch;
    setSearch(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    if (search === lastInUrl.current) return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      if (search) url.searchParams.set(TRANSACTION_SEARCH_PARAM, search);
      else url.searchParams.delete(TRANSACTION_SEARCH_PARAM);
      lastInUrl.current = search;
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }, WRITE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  return { search, setSearch };
}

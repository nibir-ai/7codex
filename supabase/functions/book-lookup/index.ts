import { isbn, ServiceError } from "../_shared/core.ts";
import { lookupClient, reserve, response, serve } from "../_shared/http.ts";
import { lookupBook, searchBooks } from "../_shared/providers.ts";

const marketOf = (value: unknown): string =>
  typeof value === "string" && /^[A-Z]{2}$/.test(value) ? value : "IN";

serve(async (request, body) => {
  const market = marketOf(body.market);
  if (body.action === "search") {
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if(query.length<2 || query.length>160) throw new ServiceError(400,"INVALID_QUERY");
    return response({books: await searchBooks(query,await lookupClient(request),market,AbortSignal.timeout(9500))});
  }
  const canonical = isbn(body.isbn);
  if (!canonical || canonical !== body.isbn) {
    throw new ServiceError(400, "INVALID_ISBN");
  }
  // lookupBook checks the cache first and only reserves quota on a miss.
  return response(await lookupBook(canonical, AbortSignal.timeout(8500), market, await lookupClient(request)));
});

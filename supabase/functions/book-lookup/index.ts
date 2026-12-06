import { isbn, ServiceError } from "../_shared/core.ts";
import { lookupClient, reserve, response, serve } from "../_shared/http.ts";
import { lookupBook, searchBooks } from "../_shared/providers.ts";

serve(async (request, body) => {
  if (body.action === "search") {
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if(query.length<2 || query.length>160) throw new ServiceError(400,"INVALID_QUERY");
    return response({books: await searchBooks(query,await lookupClient(request),AbortSignal.timeout(9500))});
  }
  const canonical = isbn(body.isbn);
  if (!canonical || canonical !== body.isbn || body.market !== "IN") {
    throw new ServiceError(400, "INVALID_ISBN");
  }
  await reserve(await lookupClient(request), "lookup");
  return response(await lookupBook(canonical, AbortSignal.timeout(8500)));
});

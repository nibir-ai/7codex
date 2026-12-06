import { ServiceError } from "../_shared/core.ts";
import {
  authenticate,
  deleteAuthUser,
  response,
  rpc,
  serve,
} from "../_shared/http.ts";

serve(async (request, body) => {
  if (body.confirm !== true) {
    throw new ServiceError(400, "CONFIRMATION_REQUIRED");
  }
  const { owner, session } = await authenticate(request);
  if (
    await rpc("margin_delete_begin", {
      owner_id: owner,
      session_uuid: session,
    }) !== true
  ) {
    throw new ServiceError(403, "RECENT_SIGN_IN_REQUIRED");
  }
  await deleteAuthUser(owner);
  return response({ deleted: true });
});

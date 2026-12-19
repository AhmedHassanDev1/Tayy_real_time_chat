import { GraphQLError } from "graphql";
import { authenticate, tokenFromRequest } from "./utils/session.js";
import { limit } from "./Services/access.js";

const context = async ({ req }) => {
  const session = await authenticate(tokenFromRequest(req));
  if (!session) {
    throw new GraphQLError("authentication required", { extensions: { code: "UNAUTHENTICATED", http: { status: 401 } } });
  }
  limit(`api:${session.user_id}`, 600, 60_000);
  return { user_id: session.user_id, sid: session.sid, ip: req.ip };
};

export default context;

import { GraphQLError } from "graphql"

// Errors whose message is safe to show to the client.
const STATUS = { BAD_USER_INPUT: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, RATE_LIMITED: 429 }

export class AppError extends GraphQLError {
  constructor(code, message) {
    super(message, { extensions: { code } })
    this.status = STATUS[code] ?? 400
  }
}

/**
 * The part of the request that controllers read after JwtAuthGuard has run:
 * `req.user` is what JwtStrategy.validate returns (sub is the user id).
 */
export interface AuthenticatedRequest {
  user: {
    sub: string;
    /** Access-token id; present on tokens issued since sessions were tracked. */
    jti?: string;
    /** Session (refresh family) id. */
    sid?: string;
  };
}

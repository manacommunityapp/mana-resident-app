import { ManaApiError } from '@manacommunityapp/api-sdk';

/**
 * Maps API errors for optional/module-gated features into a clear user-facing
 * unavailability message instead of leaving a page looking silently empty.
 */
export function unavailableReason(cause: unknown, featureName: string): string {
  if (cause instanceof ManaApiError) {
    if (cause.status === 403) {
      return `${featureName} is not enabled for this community or account.`;
    }
    if (cause.status === 501) {
      return `${featureName} is not available yet on this server.`;
    }
    if (cause.status === 503) {
      return `${featureName} is currently switched off on this server.`;
    }
    if (cause.status === 404) {
      return `${featureName} is not enabled on this server.`;
    }
    if (cause.status >= 500) {
      return `${featureName} could not be loaded right now (server error ${cause.status}).`;
    }
    return cause.message || `${featureName} is unavailable right now.`;
  }
  return cause instanceof Error ? cause.message : `${featureName} is unavailable right now.`;
}

export function isSwitchedOffError(cause: unknown): boolean {
  return cause instanceof ManaApiError && (cause.status === 403 || cause.status === 404 || cause.status === 501 || cause.status === 503);
}

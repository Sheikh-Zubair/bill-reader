import { ApiError } from './api';

const ACTIONS: Partial<Record<ApiError['code'], string>> = {
  NETWORK: 'Start the backend with the command in the README, then try again.',
  INVALID_FILE_TYPE: 'Choose a PNG or JPEG photo or scan of the bill.',
  FILE_TOO_LARGE: 'Use a smaller image or compress the photo.',
  UNREADABLE_IMAGE: 'Retake the photo in good light, flat and in focus.',
  NOT_A_BILL: 'Upload a K-Electric, LESCO or IESCO electricity bill.',
  AI_NOT_CONFIGURED:
    'Add your provider and API key to source/.env and restart the backend.',
  AI_AUTH_FAILED: 'Check the API key in source/.env.',
  AI_RATE_LIMITED: 'Wait a minute, then try again.',
  RATE_LIMITED: 'Wait a minute, then try again.',
  AI_TIMEOUT: 'Try again. Large or blurry images take longer.',
  AI_BAD_OUTPUT: 'Try again.',
  SESSION_NOT_FOUND: 'Upload the bill again.',
  BATCH_BUSY: 'Wait for the current run to finish.',
  INVALID_PATH: 'Use a folder inside the project, e.g. docs/test/bills.',
};

export type FriendlyError = { title: string; action: string | null };

export function friendlyError(err: unknown): FriendlyError {
  if (err instanceof ApiError)
    return { title: err.message, action: ACTIONS[err.code] ?? null };
  return { title: 'Something went wrong.', action: 'Please try again.' };
}

import { cloudTryOnProvider } from './cloudProvider';
import { localTryOnProvider } from './localProvider';
import type { TryOnProvider } from './types';

export const tryOnProviders: TryOnProvider[] = [localTryOnProvider, cloudTryOnProvider];

export type TryOnProviderKind = 'local' | 'cloud';

export function getTryOnProvider(kind: TryOnProviderKind = 'local'): TryOnProvider {
  if (kind === 'cloud' && cloudTryOnProvider.isAvailable()) return cloudTryOnProvider;
  return localTryOnProvider;
}

export type {
  TryOnProvider,
  TryOnRequest,
  TryOnResult,
  TryOnProgress,
  TryOnFit,
  TryOnPerson,
} from './types';

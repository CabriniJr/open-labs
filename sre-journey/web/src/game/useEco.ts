import { useWorld } from '../world';
import type { Eco } from './eco';

/** a economia do último retrato da engine */
export function useEco(): Eco | undefined {
  return useWorld().eco as Eco | undefined;
}

import { state } from '../src/utils/state';

/** Each run starts with a brand-new Agent. */
export default function globalSetup(): void {
  state.clear();
}

import * as R from 'react/jsx-dev-runtime';
import { speak } from './index.ts';

export type { JSX } from 'react';
export const Fragment = R.Fragment;
type Make = (type: unknown, props: unknown, ...rest: unknown[]) => unknown;
export const jsxDEV: Make = (type, props, ...rest) => (R as unknown as { jsxDEV: Make }).jsxDEV(type, speak(props), ...rest);

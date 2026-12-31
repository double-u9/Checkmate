import * as R from 'react/jsx-runtime';
import { speak } from './index.ts';

export type { JSX } from 'react';
export const Fragment = R.Fragment;
export const jsx: typeof R.jsx = (type, props, key) => R.jsx(type, speak(props), key);
export const jsxs: typeof R.jsxs = (type, props, key) => (Array.isArray((props as { children?: unknown }).children) ? R.jsxs : R.jsx)(type, speak(props), key);

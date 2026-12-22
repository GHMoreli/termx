/// <reference types="vite/client" />
import type { DetailedHTMLProps, HTMLAttributes } from 'react';
import type { TermxApi } from '../preload/index.d';

declare global {
  interface Window {
    termx: TermxApi;
  }
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      webview: DetailedHTMLProps<
        HTMLAttributes<HTMLElement> & {
          src?: string;
          partition?: string;
          allowpopups?: boolean | string;
        },
        HTMLElement
      >;
    }
  }
}

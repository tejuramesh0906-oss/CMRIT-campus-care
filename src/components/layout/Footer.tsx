/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-white py-6 px-4 sm:px-6 lg:px-8 text-xs text-slate-500">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-slate-700">CMR Institute of Technology</span>
          <span aria-hidden="true">·</span>
          <span>AECS Layout, ITPL Main Road, Kundalahalli, Bengaluru, Karnataka 560037</span>
        </div>
        <div className="flex items-center gap-4 text-slate-500">
          <span>Campus Care Grievance Cell</span>
          <span aria-hidden="true">·</span>
          <span>Helpline: +91 80 2852 4466</span>
          <span aria-hidden="true">·</span>
          <span>Official Domain: cmrit.ac.in</span>
        </div>
      </div>
    </footer>
  );
};

import React from "react";

// Olive "Verified by LUCE" pill shown on LUCE-submitted reports.
const VerifiedBadge: React.FC = () => (
  <span className="inline-block rounded-full bg-accent-olive px-[0.55rem] py-1 text-[0.7rem] leading-none font-bold whitespace-nowrap text-fg">
    &#10003; Verified by LUCE
  </span>
);

export default VerifiedBadge;

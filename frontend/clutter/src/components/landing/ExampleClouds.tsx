"use client";

import CloudLogo, { CLOUD_LOGOS } from "@/components/common/CloudLogo";
import { exampleCombos } from "@/lib/features/examples/types";
import { Fragment } from "react";
import type { LandingExample } from "./exampleList";

// A client component because the cloud names come from the logo registry,
// which is a client module.
const cloudName = (connector: string) => CLOUD_LOGOS[connector]?.shortName ?? connector;

// Where an example runs: on each listed cloud alone, on the first beside one
// it is shared with, or as one deployment over all of them.
export function ExampleClouds({ example }: { example: LandingExample }) {
  const { clouds, split } = example;
  if (split) {
    return (
      <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1">
          {clouds.map((c) => (
            <CloudLogo key={c} connector={c} size={18} />
          ))}
        </span>
        {clouds.map(cloudName).join(" and ")}, in one deployment
      </p>
    );
  }
  const combos = exampleCombos(example);
  const shared = combos.some((c) => c.length > 1);
  return (
    <ul aria-label="Builds on" className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
      {combos.map((combo, i) => (
        <li key={combo.join("+")} className="flex items-center gap-1.5">
          {shared && i > 0 && <span>or</span>}
          {combo.map((c, j) => (
            <Fragment key={c}>
              {j > 0 && <span>+</span>}
              <span className="border-border inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 font-medium">
                <CloudLogo connector={c} size={16} />
                {cloudName(c)}
              </span>
            </Fragment>
          ))}
        </li>
      ))}
    </ul>
  );
}

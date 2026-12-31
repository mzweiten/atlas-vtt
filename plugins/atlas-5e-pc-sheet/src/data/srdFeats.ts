import type { FeatureEntry } from '../types';

/**
 * SRD 5.1 only includes Grappler as a named feat; additional/homebrew feats
 * load automatically from the user's configured vault feats folder.
 */
export const SRD_2014_FEATS: readonly FeatureEntry[] = [
  {
    id: 'feat-grappler',
    name: 'Grappler',
    kind: 'feat',
    source: 'SRD 5.1',
    description: 'Prerequisite: STR 13+. Advantage on attack rolls against a creature you are grappling. You can use your action to try to pin a grappled creature (both become restrained).',
    maxUses: 0,
    used: 0,
    recharge: 'none',
  },
  {
    id: 'feat-asi',
    name: 'Ability Score Improvement',
    kind: 'feat',
    source: 'SRD 5.1',
    description: 'Increase one ability score of your choice by 2, or increase two ability scores of your choice by 1 (max 20).',
    maxUses: 0,
    used: 0,
    recharge: 'none',
  },
];

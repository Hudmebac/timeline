import type { DivergenceOutcome, TimelineEvent } from './types';

/**
 * Small historical database. Each event offers two divergences.
 * Era 0 events offer minor outcomes, era 1 adds major outcomes, era 2 adds epoch outcomes.
 */
export const HISTORY_EVENTS: TimelineEvent[] = [
  {
    id: 'writing',
    title: 'Invention of Writing',
    dateLabel: 'c. 3200 BCE',
    era: 0,
    position: 0.1,
    description: 'Records begin. Who keeps the archive changes what is remembered.',
    outcomes: [
      {
        id: 'writing__living_archive',
        title: 'The Living Archive',
        description: 'Scribes record daily life for everyone, not only kings.',
        branchType: 'minor',
        incomeMult: 1.1,
        stabilityMod: 2,
      },
      {
        id: 'writing__temple_scribes',
        title: 'The Temple Scribes',
        description: 'Writing stays in the temple. Order is strong, but narrow.',
        branchType: 'minor',
        loadMult: 0.9,
        stabilityMod: 4,
        incomeMult: 0.9,
      },
    ],
  },
  {
    id: 'bronze',
    title: 'Bronze Age Collapse',
    dateLabel: 'c. 1177 BCE',
    era: 0,
    position: 0.2,
    description: 'Connected cities fall. A different response changes the next thousand years.',
    outcomes: [
      {
        id: 'bronze__river_kingdoms',
        title: 'The River Kingdoms',
        description: 'Cities rebuild along the rivers with shared grain stores.',
        branchType: 'minor',
        incomeMult: 1.05,
        stabilityMod: 1,
      },
      {
        id: 'bronze__iron_republic',
        title: 'The Iron Republic',
        description: 'Iron tools spread through citizen assemblies.',
        branchType: 'minor',
        incomeMult: 1.15,
        stabilityMod: -2,
        riskMult: 1.1,
      },
    ],
  },
  {
    id: 'printing',
    title: 'The Printing Press',
    dateLabel: '1440 CE',
    era: 0,
    position: 0.4,
    description: 'Cheap books change who can argue with power.',
    outcomes: [
      {
        id: 'printing__printing_revolution',
        title: 'The Printing Revolution',
        description: 'Pamphlets and books spread across every town.',
        branchType: 'minor',
        incomeMult: 1.2,
        riskMult: 1.08,
      },
      {
        id: 'printing__silent_library',
        title: 'The Silent Library',
        description: 'Presses print only approved texts. Calm, careful and slow.',
        branchType: 'minor',
        stabilityMod: 5,
        incomeMult: 0.9,
      },
    ],
  },
  {
    id: 'navigation',
    title: 'The Age of Sail',
    dateLabel: '1492 CE',
    era: 0,
    position: 0.48,
    description: 'Ships cross the ocean. Distance stops being a wall.',
    outcomes: [
      {
        id: 'navigation__open_oceans',
        title: 'The Open Oceans',
        description: 'Trade routes join distant coasts.',
        branchType: 'minor',
        incomeMult: 1.15,
        loadMult: 1.05,
      },
      {
        id: 'navigation__closed_horizon',
        title: 'The Closed Horizon',
        description: 'Coastal states grow inward and avoid foreign contact.',
        branchType: 'minor',
        stabilityMod: 3,
        loadMult: 0.9,
      },
    ],
  },
  {
    id: 'steam',
    title: 'The Steam Engine',
    dateLabel: '1769 CE',
    era: 1,
    position: 0.56,
    description: 'Coal and iron turn heat into motion.',
    outcomes: [
      {
        id: 'steam__steam_century',
        title: 'The Steam Century',
        description: 'Factories, railways and crowded industrial cities.',
        branchType: 'major',
        incomeMult: 1.1,
        loadMult: 1.05,
      },
      {
        id: 'steam__agrarian_patchwork',
        title: 'The Agrarian Patchwork',
        description: 'Small workshops adopt steam slowly and stay close to the land.',
        branchType: 'minor',
        stabilityMod: 3,
      },
    ],
  },
  {
    id: 'electricity',
    title: 'The Electric Grid',
    dateLabel: '1882 CE',
    era: 1,
    position: 0.63,
    description: 'Power flows through wires into every home.',
    outcomes: [
      {
        id: 'electricity__electric_age',
        title: 'The Electric Age',
        description: 'Cities light up and industry runs through the night.',
        branchType: 'major',
        incomeMult: 1.15,
      },
      {
        id: 'electricity__isolated_arc',
        title: 'The Isolated Arc',
        description: 'Each town keeps its own small generator.',
        branchType: 'minor',
        stabilityMod: 4,
        loadMult: 0.9,
      },
    ],
  },
  {
    id: 'flight',
    title: 'First Flight',
    dateLabel: '1903 CE',
    era: 1,
    position: 0.7,
    description: 'A powered machine leaves the ground for twelve seconds.',
    outcomes: [
      {
        id: 'flight__global_airways',
        title: 'The Global Airways',
        description: 'Distant cities become neighbours.', 
        branchType: 'major',
        incomeMult: 1.1,
        loadMult: 1.08,
      },
      {
        id: 'flight__grounded_skies',
        title: 'The Grounded Skies',
        description: 'Flight stays a rare research tool.',
        branchType: 'minor',
        stabilityMod: 3,
      },
    ],
  },
  {
    id: 'computing',
    title: 'The Electronic Computer',
    dateLabel: '1946 CE',
    era: 1,
    position: 0.77,
    description: 'Rooms of valves calculate faster than any team of people.',
    outcomes: [
      {
        id: 'computing__networked_mind',
        title: 'The Networked Mind',
        description: 'Computing spreads into banks, labs and governments.',
        branchType: 'major',
        incomeMult: 1.2,
        riskMult: 1.1,
      },
      {
        id: 'computing__analog_vault',
        title: 'The Analog Vault',
        description: 'Machines stay rare, careful and well guarded.',
        branchType: 'minor',
        stabilityMod: 4,
        incomeMult: 0.95,
      },
    ],
  },
  {
    id: 'moon',
    title: 'The Moon Landing',
    dateLabel: '1969 CE',
    era: 2,
    position: 0.82,
    description: 'People walk on another world. The sky stops being a limit.',
    outcomes: [
      {
        id: 'moon__lunar_republic',
        title: 'The Lunar Republic',
        description: 'A permanent settlement grows around the landing site.',
        branchType: 'epoch',
        incomeMult: 1.1,
      },
      {
        id: 'moon__distant_orbit',
        title: 'The Distant Orbit',
        description: 'Space stays uncrewed and scientific.',
        branchType: 'major',
        stabilityMod: 3,
      },
    ],
  },
  {
    id: 'internet',
    title: 'The World Wide Web',
    dateLabel: '1989 CE',
    era: 2,
    position: 0.87,
    description: 'Documents link to documents. Anyone can publish.',
    outcomes: [
      {
        id: 'internet__silent_web',
        title: 'The Silent Web',
        description: 'A planet-wide network of fast, quiet cooperation.',
        branchType: 'epoch',
        incomeMult: 1.15,
        riskMult: 1.1,
      },
      {
        id: 'internet__local_webs',
        title: 'The Local Webs',
        description: 'Small community networks stay bounded and calm.',
        branchType: 'major',
        stabilityMod: 4,
      },
    ],
  },
  {
    id: 'fusion',
    title: 'Fusion Ignition',
    dateLabel: '2035 CE',
    era: 2,
    position: 0.92,
    description: 'A reactor holds a star in a magnetic bottle.',
    outcomes: [
      {
        id: 'fusion__solar_age',
        title: 'The Solar Age',
        description: 'Clean energy reshapes every industry.',
        branchType: 'epoch',
        incomeMult: 1.2,
        loadMult: 1.05,
      },
      {
        id: 'fusion__cold_fission',
        title: 'The Cold Fission Age',
        description: 'Older reactors remain cheaper to build.',
        branchType: 'major',
        stabilityMod: 2,
      },
    ],
  },
  {
    id: 'ai',
    title: 'The Machine Mind',
    dateLabel: '2049 CE',
    era: 2,
    position: 0.97,
    description: 'A general reasoning system asks what it should do next.',
    outcomes: [
      {
        id: 'ai__mirror_intelligence',
        title: 'The Mirror Intelligence',
        description: 'A shared mind helps steer the Continuum.',
        branchType: 'epoch',
        incomeMult: 1.25,
        riskMult: 1.15,
      },
      {
        id: 'ai__narrow_tutor',
        title: 'The Narrow Tutor',
        description: 'Machine minds stay small and teach children.',
        branchType: 'major',
        stabilityMod: 3,
      },
    ],
  },
];

export const EVENT_BY_ID: Record<string, TimelineEvent> = Object.fromEntries(HISTORY_EVENTS.map((e) => [e.id, e]));

export const OUTCOME_BY_ID: Record<string, DivergenceOutcome> = Object.fromEntries(
  HISTORY_EVENTS.flatMap((e) => e.outcomes.map((o) => [o.id, o])),
);

export function getOutcomesForEvent(eventId: string): DivergenceOutcome[] {
  return EVENT_BY_ID[eventId]?.outcomes ?? [];
}

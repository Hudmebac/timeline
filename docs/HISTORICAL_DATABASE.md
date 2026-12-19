# Historical Database

`src/game/history.ts` contains 12 milestones and 24 outcomes. Each milestone has two outcomes and a position along the Prime line (0..1). All alternate outcomes are fiction.

| Milestone | Date label | Era | Outcomes |
| --- | --- | --- | --- |
| Invention of Writing | c. 3200 BCE | 0 | The Living Archive (minor), The Temple Scribes (minor) |
| Bronze Age Collapse | c. 1177 BCE | 0 | The River Kingdoms (minor), The Iron Republic (minor) |
| The Printing Press | 1440 CE | 0 | The Printing Revolution (minor), The Silent Library (minor) |
| The Age of Sail | 1492 CE | 0 | The Open Oceans (minor), The Closed Horizon (minor) |
| The Steam Engine | 1769 CE | 1 | The Steam Century (major), The Agrarian Patchwork (minor) |
| The Electric Grid | 1882 CE | 1 | The Electric Age (major), The Isolated Arc (minor) |
| First Flight | 1903 CE | 1 | The Global Airways (major), The Grounded Skies (minor) |
| The Electronic Computer | 1946 CE | 1 | The Networked Mind (major), The Analog Vault (minor) |
| The Moon Landing | 1969 CE | 2 | The Lunar Republic (epoch), The Distant Orbit (major) |
| The World Wide Web | 1989 CE | 2 | The Silent Web (epoch), The Local Webs (major) |
| Fusion Ignition | 2035 CE | 2 | The Solar Age (epoch), The Cold Fission Age (major) |
| The Machine Mind | 2049 CE | 2 | The Mirror Intelligence (epoch), The Narrow Tutor (major) |

Outcomes can modify income (`incomeMult`), load (`loadMult`), stability (`stabilityMod`) and anomaly risk (`riskMult`). Era labels and dates are display/fiction data; actual creation rules use the branch type's `minEra`.

export const italianElectoralLaw = {
  id: "it-law-180-2026",
  effectiveFrom: "2026-10-24",
  officialUrl: "https://www.gazzettaufficiale.it/eli/id/2026/10/09/26G00201/sg",
  voteThreshold: 42,
  bonusSeats: { camera: 70, senato: 35 },
  domesticSeatCaps: { camera: 220, senato: 113 },
} as const;

export const italianElectiveSeats = { camera: 400, senato: 200 } as const;

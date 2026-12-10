import approvedLawData from "../../data/it/program-approved-laws.json";

export const approvedLawIndex = approvedLawData;
export type ApprovedProgramLaw = (typeof approvedLawIndex.laws)[number];

export type VoteCount = {
  for: number;
  against: number;
  abstained?: number;
};

type GroupVote = VoteCount & {
  name: string | null;
  abstained: number;
  onDuty?: number;
  didNotVote?: number;
};

export type ParliamentaryVote = {
  chamber: "chamber" | "senate";
  stage: "final" | "confidence" | "showOfHands" | "committee" | "reading";
  act: string;
  eventId?: string;
  session?: number;
  reading?: number;
  article?: number;
  scrutiny?: "secret" | "nominal" | "showOfHands";
  date: string;
  outcome: "approved" | "rejected";
  totals?: VoteCount;
  summary?: { present?: number; voting?: number; majority?: number };
  groups?: GroupVote[];
  individualVotes?: Partial<Record<keyof VoteCount, number[]>>;
  unanimous?: boolean;
  source: string;
};

export type ParliamentaryVoteIndex = {
  people: string[];
  records: Record<string, ParliamentaryVote[]>;
};

export const parliamentaryVotePath =
  "/data/v1/it/program-parliamentary-votes.json";

export type ProgramVoteMeasure = {
  id: string;
  commitments: string[];
  title: { it: string; en: string };
  act: string;
} & (
  | { kind: "parliamentary"; lawId: number; votes: ParliamentaryVote[] }
  | { kind: "executive"; date: string; source: string }
);

export const programVoteMeasures: ProgramVoteMeasure[] = [
  {
    id: "decreto-sicurezza-2025",
    commitments: ["gov-impegno-decreti-sicurezza"],
    title: { it: "Decreto sicurezza 2025", en: "2025 public security decree" },
    act: "D.L. 48/2025 · L. 80/2025",
    kind: "parliamentary",
    lawId: 1920250080,
    votes: [
      {
        chamber: "chamber",
        stage: "final",
        act: "A.C. 2355",
        date: "2025-05-29",
        outcome: "approved",
        totals: { for: 163, against: 91, abstained: 1 },
        summary: { present: 255, voting: 254, majority: 128 },
        groups: [
          {
            name: "APERRE",
            for: 0,
            against: 5,
            abstained: 0,
            onDuty: 3,
            didNotVote: 2,
          },
          {
            name: "AVS",
            for: 0,
            against: 9,
            abstained: 0,
            onDuty: 0,
            didNotVote: 1,
          },
          {
            name: "FDI",
            for: 86,
            against: 0,
            abstained: 0,
            onDuty: 22,
            didNotVote: 8,
          },
          {
            name: "FI-PPE",
            for: 30,
            against: 0,
            abstained: 0,
            onDuty: 5,
            didNotVote: 15,
          },
          {
            name: "IVICRE",
            for: 0,
            against: 3,
            abstained: 0,
            onDuty: 1,
            didNotVote: 3,
          },
          {
            name: "LEGA",
            for: 42,
            against: 0,
            abstained: 0,
            onDuty: 9,
            didNotVote: 13,
          },
          {
            name: "M5S",
            for: 0,
            against: 23,
            abstained: 0,
            onDuty: 2,
            didNotVote: 23,
          },
          {
            name: "MISTO",
            for: 0,
            against: 2,
            abstained: 1,
            onDuty: 6,
            didNotVote: 4,
          },
          {
            name: "NM-M-C",
            for: 5,
            against: 0,
            abstained: 0,
            onDuty: 3,
            didNotVote: 2,
          },
          {
            name: "PD-IDP",
            for: 0,
            against: 49,
            abstained: 0,
            onDuty: 3,
            didNotVote: 18,
          },
        ],
        source:
          "https://documenti.camera.it/apps/votazioni/Votazionitutte/schedaVotazione.asp?CDDNATURA=FINALE&Legislatura=19&PAGESIZE=15&PagCorr=14&RifVotazione=487_114&progrID=risultatiFinStream&tipo=gruppi",
      },
      {
        chamber: "senate",
        stage: "confidence",
        act: "A.S. 1509",
        date: "2025-06-04",
        outcome: "approved",
        totals: { for: 109, against: 69, abstained: 1 },
        summary: { present: 180, voting: 179, majority: 90 },
        source:
          "https://www.senato.it/show-doc?id=1459046&leg=19&part=doc_dc&tipodoc=Resaula",
      },
    ],
  },
  {
    id: "decreto-liste-attesa-2024",
    commitments: ["gov-impegno-liste-attesa"],
    title: {
      it: "Decreto liste d’attesa",
      en: "Healthcare waiting lists decree",
    },
    act: "D.L. 73/2024 · L. 107/2024",
    kind: "parliamentary",
    lawId: 1920240107,
    votes: [
      {
        chamber: "chamber",
        stage: "final",
        act: "A.C. 1975",
        date: "2024-07-24",
        outcome: "approved",
        totals: { for: 171, against: 122, abstained: 0 },
        summary: { present: 293, voting: 293, majority: 147 },
        groups: [
          {
            name: "APERRE",
            for: 0,
            against: 7,
            abstained: 0,
            onDuty: 3,
            didNotVote: 2,
          },
          {
            name: "AVS",
            for: 0,
            against: 10,
            abstained: 0,
            onDuty: 0,
            didNotVote: 0,
          },
          {
            name: "FDI",
            for: 93,
            against: 0,
            abstained: 0,
            onDuty: 18,
            didNotVote: 7,
          },
          {
            name: "FI-PPE",
            for: 28,
            against: 0,
            abstained: 0,
            onDuty: 7,
            didNotVote: 10,
          },
          {
            name: "IVICRE",
            for: 0,
            against: 6,
            abstained: 0,
            onDuty: 0,
            didNotVote: 3,
          },
          {
            name: "LEGA",
            for: 44,
            against: 0,
            abstained: 0,
            onDuty: 11,
            didNotVote: 9,
          },
          {
            name: "M5S",
            for: 0,
            against: 34,
            abstained: 0,
            onDuty: 4,
            didNotVote: 13,
          },
          {
            name: "MISTO",
            for: 0,
            against: 5,
            abstained: 0,
            onDuty: 4,
            didNotVote: 2,
          },
          {
            name: "NM-M",
            for: 6,
            against: 0,
            abstained: 0,
            onDuty: 3,
            didNotVote: 0,
          },
          {
            name: "PD-IDP",
            for: 0,
            against: 60,
            abstained: 0,
            onDuty: 1,
            didNotVote: 8,
          },
        ],
        source:
          "https://documenti.camera.it/apps/votazioni/Votazionitutte/schedaVotazione.asp?CDDANNO=2024&CDDNATURA=FINALE&Legislatura=19&PAGESIZE=15&PagCorr=3&RifVotazione=332_1&progrID=risultatiFinStream&tipo=gruppi",
      },
      {
        chamber: "senate",
        stage: "showOfHands",
        act: "A.S. 1161",
        date: "2024-07-18",
        outcome: "approved",
        totals: { for: 87, against: 50 },
        source: "https://www.senato.it/attualita/archivio-notizie?nid=85703",
      },
    ],
  },
  {
    id: "decreto-flussi-2026-2028",
    commitments: ["gov-impegno-flussi-lavoro"],
    title: {
      it: "Decreto flussi 2026–2028",
      en: "2026–2028 work entry quotas decree",
    },
    act: "D.P.C.M.",
    kind: "executive",
    date: "2025-10-02",
    source:
      "https://www.gazzettaufficiale.it/atto/serie_generale/caricaDettaglioAtto/originario?atto.codiceRedazionale=25A05656&atto.dataPubblicazioneGazzetta=2025-10-15",
  },
];

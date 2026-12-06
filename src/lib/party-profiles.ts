export type PartyAlignment =
  "left" | "centre-left" | "centre" | "centre-right" | "right";

type PartyProfile = {
  name: string;
  logo: string;
  alignment: PartyAlignment;
};

export const partyProfiles: Partial<Record<string, PartyProfile>> = {
  "it-ir-04": {
    name: "Fratelli d'Italia",
    logo: "/party-logos/fdi.webp",
    alignment: "right",
  },
  "it-ir-20": {
    name: "Forza Italia",
    logo: "/party-logos/fi.webp",
    alignment: "centre-right",
  },
  "it-ir-29": {
    name: "Partito Democratico",
    logo: "/party-logos/pd.webp",
    alignment: "centre-left",
  },
  "it-ir-41": {
    name: "Lega",
    logo: "/party-logos/lega.webp",
    alignment: "right",
  },
  "it-ir-63": {
    name: "MoVimento 5 Stelle",
    logo: "/party-logos/m5s.webp",
    alignment: "centre-left",
  },
  "it-ir-78": {
    name: "Futuro Nazionale",
    logo: "/party-logos/fn.webp",
    alignment: "right",
  },
};

const partySymbols: Partial<Record<string, string>> = {
  "it-ir-03": "/party-logos/alternativa-popolare.webp",
  "it-ir-05": "/party-logos/psi.webp",
  "it-ir-19": "/party-logos/svp.webp",
  "it-ir-25": "/party-logos/udc.webp",
  "it-ir-32": "/party-logos/possibile.webp",
  "it-ir-47": "/party-logos/piu-europa.webp",
  "it-ir-51": "/party-logos/azione.webp",
  "it-ir-52": "/party-logos/italia-viva.webp",
  "it-ir-53": "/party-logos/radicali-italiani.webp",
  "it-ir-56": "/party-logos/noi-moderati.webp",
  "it-ir-71": "/party-logos/volt.webp",
};

// Numeric entries point to the symbol's page in the registered statute.
const registerSymbolSources: Partial<Record<string, number | string>> = {
  "it-ir-01": 17,
  "it-ir-02": "https://www.solidarieta-italia.eu/",
  "it-ir-07":
    "https://www.verdi.bz.it/it/statuto-dei-verdi-del-sudtirolo-alto-adige/",
  "it-ir-08": 29,
  "it-ir-09": 10,
  "it-ir-11": 9,
  "it-ir-13": 35,
  "it-ir-14": "https://www.maiemondiale.com/",
  "it-ir-15": 11,
  "it-ir-17": 10,
  "it-ir-18": 9,
  "it-ir-22":
    "https://conslaplata.esteri.it/wp-content/uploads/2026/10/Com.It_.Es_.La-Plata.-Liste-ammesse.pdf#page=1",
  "it-ir-26": 20,
  "it-ir-27":
    "https://www.comune.leverano.le.it/attachments/article/1372/MAN_%20ELET_2015_.pdf#page=1",
  "it-ir-28": "https://www.partitoliberaleitaliano.org/",
  "it-ir-31": 35,
  "it-ir-34": "https://www.regione.vda.it/allegato.aspx?pk=34618#page=1",
  "it-ir-37": 16,
  "it-ir-39": "https://www.regione.vda.it/allegato.aspx?pk=34618#page=1",
  "it-ir-43": "https://www.democraziasolidale.it/",
  "it-ir-44": 9,
  "it-ir-45": 8,
  "it-ir-49": 9,
  "it-ir-50": 4,
  "it-ir-54": 26,
  "it-ir-55": 12,
  "it-ir-57": 15,
  "it-ir-58": 10,
  "it-ir-59": 9,
  "it-ir-60":
    "https://www.coraggioitalia.it/wp-content/uploads/Carta_dei_Valori_Coraggio_Italia.pdf#page=1",
  "it-ir-61": 10,
  "it-ir-64": 11,
  "it-ir-65": 7,
  "it-ir-66": 11,
  "it-ir-67": 10,
  "it-ir-68": "https://www.litaliace.it/",
  "it-ir-69": 10,
  "it-ir-70": "https://rassemblementvaldotain.it/",
  "it-ir-72": 9,
  "it-ir-73": 10,
  "it-ir-74": 10,
  "it-ir-75": 13,
  "it-ir-76": 3,
  "it-ir-77": 8,
};

export function partySymbol(id: string, statuteUrl: string) {
  const source = registerSymbolSources[id];
  if (source !== undefined) {
    return {
      logo: `/party-logos/register-${id.slice("it-ir-".length)}.webp`,
      logoSource:
        typeof source === "number" ? `${statuteUrl}#page=${source}` : source,
    };
  }
  return { logo: partyProfiles[id]?.logo ?? partySymbols[id] };
}

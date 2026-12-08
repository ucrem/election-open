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

// The colour replacements kept their filenames. A new URL avoids cached grayscale copies.
const colourSymbolVersion = "2";

const partySymbols: Partial<Record<string, string>> = {
  "it-ir-03": "/party-logos/alternativa-popolare.webp",
  "it-ir-05": "/party-logos/psi.webp",
  "it-ir-19": "/party-logos/svp.webp",
  "it-ir-25": "/party-logos/udc.webp",
  "it-ir-32": "/party-logos/possibile.webp",
  "it-ir-47": "/party-logos/piu-europa.webp",
  "it-ir-51": "/party-logos/azione.webp",
  "it-ir-52": "/party-logos/italia-viva.webp",
  "it-ir-53": `/party-logos/radicali-italiani.webp?v=${colourSymbolVersion}`,
  "it-ir-56": "/party-logos/noi-moderati.webp",
  "it-ir-71": "/party-logos/volt.webp",
};

// Numeric entries point to the symbol's page in the registered statute.
const registerSymbolSources: Partial<Record<string, number | string>> = {
  "it-ir-01":
    "https://home.rifondazione.eu/wp-content/uploads/2025/08/cropped-RIFONDAZIONE3000-scaled-1-192x192.png",
  "it-ir-02": "https://www.solidarieta-italia.eu/",
  "it-ir-07":
    "https://www.verdi.bz.it/it/statuto-dei-verdi-del-sudtirolo-alto-adige/",
  "it-ir-08":
    "https://suedtiroler-freiheit.com/wp-content/uploads/2018/08/logo-pwa-splash-400x400.png",
  "it-ir-09": "https://patt.tn.it/wp-content/uploads/2025/12/LogoPatt.png",
  "it-ir-11": "https://static.leganord.org/files/LN_Statuto_2021.pdf#page=10",
  "it-ir-13": "https://europeangreens.eu/our-member-parties/it/",
  "it-ir-14": "https://www.maiemondiale.com/",
  "it-ir-15":
    "https://destreunite.it/wp-content/uploads/2026/07/Logo-Destre-Unite.jpeg",
  "it-ir-17":
    "https://www.ilcentrodemocratico.it/wp-content/uploads/2013/04/cropped-Simbolo_Cd-192x192.png",
  "it-ir-18": "https://www.italiadeivalori.it/",
  "it-ir-22":
    "https://conslaplata.esteri.it/wp-content/uploads/2026/10/Com.It_.Es_.La-Plata.-Liste-ammesse.pdf#page=1",
  "it-ir-26":
    "https://www.unionvaldotaine.org/wp-content/uploads/2026/03/cropped-logo-283x283.webp",
  "it-ir-27":
    "https://www.comune.leverano.le.it/attachments/article/1372/MAN_%20ELET_2015_.pdf#page=1",
  "it-ir-28": "https://www.partitoliberaleitaliano.org/",
  "it-ir-31":
    "https://die-freiheitlichen.com/wp-content/uploads/2018/03/favicon.png",
  "it-ir-34": "https://www.regione.vda.it/allegato.aspx?pk=34618#page=1",
  "it-ir-37":
    "https://www.movimentoidea.it/wp-content/uploads/2016/11/Movimento-Idea.png",
  "it-ir-39": "https://www.regione.vda.it/allegato.aspx?pk=34618#page=1",
  "it-ir-43": "https://www.democraziasolidale.it/",
  "it-ir-44":
    "https://www.sinistraitaliana.si/wp-content/uploads/2017/03/sinistra-italiana_simbolo.zip",
  "it-ir-45":
    "https://dait.interno.gov.it/documenti/trasparenza/POLITICHE_20220925/Contrassegni/Accettato/Piccolo/030PPA_SOST_SIE.PNG",
  "it-ir-49": "https://www.pattoperilnord.it/assets/images/logo.png",
  "it-ir-50":
    "https://dait.interno.gov.it/documenti/trasparenza/politiche2018/Contrassegni/Accettato/Piccolo/007DIECIVOLTEMEGLIO_SIE.PNG",
  "it-ir-54": "https://www.team-k.eu/wp-content/uploads/2020/07/Logo_TeamK.png",
  "it-ir-55": "https://cambiamo.eu/pdf/statuto_c.pdf#page=1",
  "it-ir-57":
    "https://www.sicilianiliberi.org/wp-content/uploads/2024/09/Modulo-candidatura-assemblea-nazionale-REV.pdf#page=1",
  "it-ir-58":
    "https://www.pourlautonomie.org/wp-content/uploads/2020/08/logo_pourlautonomie_200_menu.png",
  "it-ir-59": "https://italexitperlitalia.it/assets/Italexit.svg",
  "it-ir-60":
    "https://www.coraggioitalia.it/wp-content/uploads/Carta_dei_Valori_Coraggio_Italia.pdf#page=1",
  "it-ir-61":
    "https://europeisti.org/wp-content/uploads/2021/04/logoEuropeistilight@2x.png",
  "it-ir-64":
    "https://comune.acibonaccorsi.ct.it/altri-contenuti/allegati/Allegato_4.pdf#page=12",
  "it-ir-65":
    "https://moderati.eu/wp-content/uploads/2025/01/statuto-dal-23.05.2022.pdf#page=14",
  "it-ir-66":
    "https://www.italiaalcentro.org/wp-content/uploads/2022/07/LOGOIACp.png",
  "it-ir-67": "https://sud-chiamanord.it/favicon.png",
  "it-ir-68": "https://www.litaliace.it/",
  "it-ir-69":
    "https://www.campobasetrentino.it/wp-content/uploads/2024/04/cropped-favicon-logo-neutro-1.png",
  "it-ir-70":
    "https://rassemblementvaldotain.it/wp-content/uploads/2024/05/cropped-cropped-Foto-profilo_1.png",
  "it-ir-72":
    "https://www.pattoperlautonomia.eu/images/logo/logopatto-newsletter.png",
  "it-ir-73":
    "https://dcconrotondi.it/wp-content/uploads/2025/11/Democrazia-Cristiana-con-Rotondi-500-sr.png",
  "it-ir-74":
    "https://partitoliberaldemocratico.com/wp-content/uploads/2025/04/simbolo-cmyk.png",
  "it-ir-75":
    "https://www.forzadelpopolo.org/wp-content/uploads/2023/07/cropped-confondobianco.png",
  "it-ir-76":
    "https://partitopopolarenord.org/wp-content/themes/autonomia_e_liberta/images/PPN-logo.png",
  "it-ir-77":
    "https://www.sinistrafutura.it/wp-content/uploads/2024/10/Simbolo-SF-Costituente-300x300.png",
};

export function partySymbol(id: string, statuteUrl: string) {
  const source = registerSymbolSources[id];
  if (source !== undefined) {
    return {
      logo: `/party-logos/register-${id.slice("it-ir-".length)}.webp?v=${colourSymbolVersion}`,
      logoSource:
        typeof source === "number" ? `${statuteUrl}#page=${source}` : source,
    };
  }
  return { logo: partyProfiles[id]?.logo ?? partySymbols[id] };
}

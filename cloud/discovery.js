import { norm } from "../src/analysis.js";

export const PRODUCT_CATEGORIES = {
  "Scutece": [
    "scutece", "pampers", "huggies"
  ],

  "Șervețele umede": [
    "servetele umede", "waterwipes"
  ],

  "Igienă": [
    "sampon bebelusi", "gel spalare bebe",
    "cadita", "aspirator nazal",
    "forfecuta bebe", "termometru baie"
  ],

  "Îngrijirea pielii": [
    "crema scutec", "crema bebelusi",
    "ulei bebelusi", "sudocrem",
    "bepanthen", "mustela"
  ],

  "Biberoane": [
    "biberon", "biberoane", "tetina",
    "anticolici", "anti colici"
  ],

  "Încălzitoare": [
    "incalzitor biberon",
    "incalzitor biberoane"
  ],

  "Sterilizatoare": [
    "sterilizator", "sterilizatoare"
  ],

  "Aparate formulă": [
    "baby brezza",
    "formula pro",
    "aparat preparare lapte"
  ],

  "Lapte praf": [
    "lapte praf", "formula lapte",
    "aptamil", "nan optipro",
    "hipp combiotic", "humana"
  ],

  "Haine": [
    "body bebe", "body nou nascut",
    "salopeta bebe", "pijama bebe",
    "hainute bebelusi", "newborn"
  ],

  "Accesorii": [
    "suzeta", "muselina",
    "bavetica", "prosop bebe",
    "aleze", "organizator scutece",
    "perna alaptare", "sac dormit"
  ],

  "Cărucioare": [
    "carucior", "carucioare",
    "landou"
  ],

  "Scaune auto": [
    "scaun auto", "scoica auto",
    "isofix"
  ],

  "Pătuțuri": [
    "patut", "patuturi",
    "cosleeping", "next to me"
  ],

  "Saltele": [
    "saltea bebe", "saltea patut"
  ],

  "Monitoare": [
    "baby monitor", "monitor bebe",
    "monitor bebelusi",
    "videointerfon bebe"
  ],

  "Mobilier": [
    "comoda infasat",
    "masa infasat",
    "mobilier bebe"
  ],

  "Maternitate": [
    "pompa san", "pompa de san",
    "tampoane alaptare",
    "absorbante postpartum",
    "sutien alaptare"
  ]
};

export const PREFERRED_BRANDS = [
  "Pampers",
  "Huggies",
  "Philips Avent",
  "Dr Brown",
  "NUK",
  "MAM",
  "Tommee Tippee",
  "Baby Brezza",
  "Chicco",
  "Mustela",
  "Bepanthen",
  "Sudocrem",
  "WaterWipes",
  "Joie",
  "Cybex",
  "Maxi Cosi",
  "Kinderkraft",
  "Medela",
  "Lansinoh"
];

export function identifyCategory(text) {
  const value = norm(text);

  const matches = Object.entries(PRODUCT_CATEGORIES)
    .flatMap(([category, keywords]) =>
      keywords.map(keyword => ({
        category,
        keyword: norm(keyword)
      }))
    )
    .sort((a, b) => b.keyword.length - a.keyword.length);

  const match = matches.find(({ keyword }) =>
    (" " + value + " ").includes(" " + keyword + " ")
  );

  return match?.category || null;
}

export function identifyBrand(text) {
  const value = " " + norm(text) + " ";

  return PREFERRED_BRANDS.find(brand =>
    value.includes(" " + norm(brand) + " ")
  ) || null;
}

export function getSearchTerms() {
  return [
    ...new Set(
      Object.values(PRODUCT_CATEGORIES).flat()
    )
  ];
}

export function isBabyProduct(text) {
  return identifyCategory(text) !== null;
}

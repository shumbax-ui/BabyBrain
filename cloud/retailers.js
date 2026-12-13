export const RETAILERS = {
  "eMAG": "www.emag.ro",
  "Bebe Tei": "comenzi.bebetei.ro",
  "Farmacia Tei": "comenzi.farmaciatei.ro",
  "Dr. Max": "www.drmax.ro",
  "Help Net": "www.helpnet.ro",
  "Carrefour": "carrefour.ro",
  "Auchan": "www.auchan.ro",
  "Kaufland": "www.kaufland.ro",
  "Lidl": "www.lidl.ro",
  "dm": "www.dm.ro",
  "Noriel": "noriel.ro",
  "Nichiduta": "www.nichiduta.ro",
  "Altex": "altex.ro",
  "Notino": "www.notino.ro",
  "Ozone": "www.ozone.ro",

  "BabyNeeds": "www.babyneeds.ro",
  "BestKids": "www.bestkids.ro",
  "ErFi": "www.erfi.ro",
  "BebeBliss": "www.bebebliss.ro",
  "BebeNou": "www.bebenou.ro",
  "Chicco": "www.chicco.ro",
  "Catena": "www.catena.ro",
  "Farmacia DONA": "www.farmaciiledona.ro",
  "Spring Farma": "www.springfarma.com",
  "Remedium Farm": "www.remediumfarm.ro",
  "Freshful": "www.freshful.ro",
  "Sezamo": "www.sezamo.ro",
  "Bringo": "www.bringo.ro",
  "Pepco": "pepco.ro",
  "Sinsay": "www.sinsay.com",
  "H&M": "www2.hm.com"
};

export const ALLOWED_HOSTS = new Set(
  Object.values(RETAILERS)
);

export function isAllowedRetailer(host) {
  return ALLOWED_HOSTS.has(host);
}

export function getRetailers() {
  return Object.entries(RETAILERS).map(
    ([name, host]) => ({
      name,
      host
    })
  );
}

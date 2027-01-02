// Football shirt collection, read off the photos of the rack (December 2026).
// A "?" comment marks something that is a best guess from the photo.
//
// A shirt:
//   club     club or national team name
//   country  ISO 3166 alpha-2 code ("NL"), or a key of COUNTRY_NAMES below
//   year     the year the season started (2023 = season 2023/24)
//   season   optional text shown instead of the year, e.g. "2024–27" for a shirt worn several seasons
//   national true for a national team: the season then shows as one year
//   type     "home" | "away" | "third" | "keeper" | "special" | "retro" | "other"
//            ("other" = Overig: not a football shirt; year and stadium may be left out)
//   brand    kit maker ("" when unknown)
//   colors   [main, second, trim]: used for the drawn shirt until there is a photo
//   pattern  "plain" | "stripes" | "hoops" | "halves" | "band" | "hband" | "sleeves"
//   stadium  a key of STADIUMS below
//   player   optional name and number on the back
//   own      true for the shirt Juul wears on the dress-up photo (see Paspop.jsx): that one shows the photo untouched
//   photo    optional path under public/. Usually not needed: an image in
//            src/assets/shirts/ named after the shirt is picked up by itself (see shirtSlug)
//
// A stadium: name, city (Dutch), cityEn (only when the English name differs),
// lat / lon, capacity (rounded) and the year it opened (optional).
// photo is a freely licensed Wikimedia Commons picture loaded straight from Wikimedia;
// wiki is the English Wikipedia article it comes from, used for the credit link.

export const COUNTRY_NAMES = {
  ENG: { nl: "Engeland", en: "England" },
  YU: { nl: "Joegoslavië", en: "Yugoslavia" },
};

export const STADIUMS = {
  philips:   { name: "Philips Stadion", city: "Eindhoven", lat: 51.4417, lon: 5.4675, capacity: 35000, opened: 1913, wiki: "Philips_Stadion", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Philipsstadion%2C_2019.jpg/500px-Philipsstadion%2C_2019.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Philipsstadion,_2019.jpg" },
  arena:     { name: "Johan Cruijff ArenA", city: "Amsterdam", lat: 52.3143, lon: 4.9419, capacity: 55900, opened: 1996, wiki: "Johan_Cruyff_Arena", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Amsterdam_Arena%2C_Netherlands.jpg/500px-Amsterdam_Arena%2C_Netherlands.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Amsterdam_Arena,_Netherlands.jpg" },
  bvv:       { name: "FC De Weg Kwijt Stadion", city: "Den Bosch", lat: 51.701, lon: 5.3235, capacity: 100000 }, // capacity as given by Juul
  emmen:     { name: "De Oude Meerdijk", city: "Emmen", lat: 52.7744, lon: 6.9453, capacity: 8600, opened: 1977, wiki: "De_Oude_Meerdijk", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Oude_Meerdijk_2022.jpg/500px-Oude_Meerdijk_2022.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Oude_Meerdijk_2022.jpg" },
  sansiro:   { name: "San Siro", city: "Milaan", cityEn: "Milan", lat: 45.4781, lon: 9.124, capacity: 75800, opened: 1926, wiki: "San_Siro", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/San_Siro_Stadium_02.jpg/500px-San_Siro_Stadium_02.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:San_Siro_Stadium_02.jpg" },
  franchi:   { name: "Stadio Artemio Franchi", city: "Florence", lat: 43.7808, lon: 11.2822, capacity: 43100, opened: 1931, wiki: "Stadio_Artemio_Franchi", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Firenze%2C_stadio_artemio_franchi%2C_campo_da_gioco%2C_10%2C0.jpg/500px-Firenze%2C_stadio_artemio_franchi%2C_campo_da_gioco%2C_10%2C0.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Firenze,_stadio_artemio_franchi,_campo_da_gioco,_10,0.jpg" },
  dragao:    { name: "Estádio do Dragão", city: "Porto", lat: 41.1617, lon: -8.5836, capacity: 50000, opened: 2003, wiki: "Estádio_do_Dragão", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/Est%C3%A1dio_do_Drag%C3%A3o_%288468978586%29.jpg/500px-Est%C3%A1dio_do_Drag%C3%A3o_%288468978586%29.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Est%C3%A1dio_do_Drag%C3%A3o_(8468978586).jpg" },
  alvalade:  { name: "Estádio José Alvalade", city: "Lissabon", cityEn: "Lisbon", lat: 38.7612, lon: -9.1608, capacity: 50100, opened: 2003 },
  sanmames:  { name: "San Mamés", city: "Bilbao", lat: 43.2642, lon: -2.9494, capacity: 53300, opened: 2013, wiki: "San_Mamés_Stadium_(2013)", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/San_Mames_Barria%2C_Bilbo%2C_Euskal_Herria.jpeg/500px-San_Mames_Barria%2C_Bilbo%2C_Euskal_Herria.jpeg", photoPage: "https://commons.wikimedia.org/wiki/File:San_Mames_Barria,_Bilbo,_Euskal_Herria.jpeg" },
  portman:   { name: "Portman Road", city: "Ipswich", lat: 52.055, lon: 1.1447, capacity: 30000, opened: 1884, wiki: "Portman_Road", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/09/Portman_Road_aerial.jpg/500px-Portman_Road_aerial.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Portman_Road_aerial.jpg" },
  cbs:       { name: "Coventry Building Society Arena", city: "Coventry", lat: 52.4481, lon: -1.4956, capacity: 32600, opened: 2005, wiki: "Coventry_Building_Society_Arena", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/Coventry_Building_Society_Arena_november_2025.jpg/500px-Coventry_Building_Society_Arena_november_2025.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Coventry_Building_Society_Arena_november_2025.jpg" },
  mkm:       { name: "MKM Stadium", city: "Hull", lat: 53.7465, lon: -0.3678, capacity: 25400, opened: 2002, wiki: "MKM_Stadium", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/KC_Stadium_in_day.jpg/500px-KC_Stadium_in_day.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:KC_Stadium_in_day.jpg" },
  marakana:  { name: "Stadion Rajko Mitić", city: "Belgrado", cityEn: "Belgrade", lat: 44.7832, lon: 20.4649, capacity: 51800, opened: 1963, wiki: "Rajko_Mitić_Stadium", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Eternal_derby_No_129_-_Marakana_-_North.jpg/500px-Eternal_derby_No_129_-_Marakana_-_North.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Eternal_derby_No_129_-_Marakana_-_North.jpg" },
  tirana:    { name: "Arena Kombëtare", city: "Tirana", lat: 41.3183, lon: 19.8236, capacity: 22500, opened: 2019, wiki: "Arena_Kombëtare", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Arena_Komb%C3%ABtare%2C_Tiran%C3%AB.jpg/500px-Arena_Komb%C3%ABtare%2C_Tiran%C3%AB.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Arena_Komb%C3%ABtare,_Tiran%C3%AB.jpg" },
  armia:     { name: "Stadion Balgarska Armia", city: "Sofia", lat: 42.6843, lon: 23.3397, capacity: 18500, opened: 1967, wiki: "Stadion_Balgarska_Armia", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/CSKA-Fans-Balgarska-Armia-Stadium.jpg/500px-CSKA-Fans-Balgarska-Armia-Stadium.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:CSKA-Fans-Balgarska-Armia-Stadium.jpg" }, // rebuilt, reopening 2026
  lokosofia: { name: "Stadion Lokomotiv", city: "Sofia", lat: 42.7386, lon: 23.3147, capacity: 22000, opened: 1985 }, // facts?
  tokyo:     { name: "Japan National Stadium", city: "Tokio", cityEn: "Tokyo", lat: 35.6778, lon: 139.7145, capacity: 68000, opened: 2019, wiki: "Japan_National_Stadium", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Japan_National_Stadium_210722f.jpg/500px-Japan_National_Stadium_210722f.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Japan_National_Stadium_210722f.jpg" },
  sky:       { name: "Sky Stadium", city: "Wellington", lat: -41.273, lon: 174.7858, capacity: 34500, opened: 2000, wiki: "Wellington_Regional_Stadium", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Wellington_Regional_Stadium_2024-09-28.jpg/500px-Wellington_Regional_Stadium_2024-09-28.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Wellington_Regional_Stadium_2024-09-28.jpg" },
  varzea:    { name: "Estádio da Várzea", city: "Praia", lat: 14.9161, lon: -23.5122, capacity: 8000, opened: 2006, wiki: "Estádio_da_Várzea", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Est%C3%A1dio_da_V%C3%A1rzea.jpg/500px-Est%C3%A1dio_da_V%C3%A1rzea.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Est%C3%A1dio_da_V%C3%A1rzea.jpg" },
  sarmiento: { name: "Estadio Fragata Presidente Sarmiento", city: "Isidro Casanova", lat: -34.695, lon: -58.5869, capacity: 25000, opened: 1969, wiki: "Estadio_Fragata_Presidente_Sarmiento", photo: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Estadio_Fragata_Presidente_Sarmiento_vista_de_la_platea_y_tribuna_norte.jpg/500px-Estadio_Fragata_Presidente_Sarmiento_vista_de_la_platea_y_tribuna_norte.jpg", photoPage: "https://commons.wikimedia.org/wiki/File:Estadio_Fragata_Presidente_Sarmiento_vista_de_la_platea_y_tribuna_norte.jpg" }, // sources say 16,200 to 25,000
  mandiyu:   { name: "Estadio José Antonio Romero Feris", city: "Corrientes", lat: -27.48, lon: -58.82, capacity: 15000, opened: 1986 }, // facts?
};

const W = "#ffffff", K = "#141414", R = "#c8102e";

export const SHIRTS = [
  { club: "PSV", country: "NL", year: 2026, type: "special", brand: "Puma", colors: [R, W], pattern: "stripes", stadium: "philips" }, // Coen Dillen tribute shirt (October 2026), 1950s style with the old crest
  { club: "PSV", country: "NL", year: 2026, type: "away", brand: "Puma", colors: [W, W, "#f08a1c"], pattern: "plain", stadium: "philips" },
  { club: "PSV", country: "NL", year: 2025, type: "away", brand: "Puma", colors: ["#1b2340", "#1b2340", W], pattern: "plain", stadium: "philips" },
  { club: "PSV", country: "NL", year: 2004, type: "home", brand: "Nike", colors: [R, W], pattern: "stripes", stadium: "philips", player: "Farfán 17" }, // Champions League sleeve patch
  { club: "FC Emmen", country: "NL", year: 2022, type: "special", brand: "hummel", colors: ["#d8454f", "#d8454f", W], pattern: "plain", stadium: "emmen" }, // #CheckJeBallen shirt? not a regular home shirt
  { club: "FC De Weg Kwijt", country: "NL", year: 2024, season: "2024–27", type: "home", brand: "", colors: ["#7ac142", W, K], pattern: "stripes", stadium: "bvv", player: "18", own: true }, // own team, worn 2024 until at least 2027
  { club: "Nederland", country: "NL", year: 2026, national: true, type: "home", brand: "Nike", colors: ["#f4581c", "#f4581c", K], pattern: "plain", stadium: "arena", player: "Dumfries 22" },
  { club: "Nederland", country: "NL", year: 2012, national: true, type: "away", brand: "Nike", colors: [K, K, "#f36c21"], pattern: "plain", stadium: "arena", player: "Robben 11" },
  { club: "Inter", country: "IT", year: 2025, type: "home", brand: "Nike", colors: ["#0a3d91", K], pattern: "stripes", stadium: "sansiro", player: "Dumfries 2" },
  { club: "AC Milan", country: "IT", year: 2006, type: "home", brand: "adidas", colors: [R, K], pattern: "stripes", stadium: "sansiro", player: "Kaká 22" },
  { club: "Fiorentina", country: "IT", year: 1998, type: "home", brand: "Fila", colors: ["#4b2f9c", "#4b2f9c", W], pattern: "plain", stadium: "franchi", player: "Batistuta 9" },
  { club: "FC Porto", country: "PT", year: 2025, type: "home", brand: "New Balance", colors: ["#1d4f9c", W], pattern: "stripes", stadium: "dragao", player: "De Jong 26" },
  { club: "Sporting CP", country: "PT", year: 2025, type: "home", brand: "Nike", colors: ["#1f7a3a", W, K], pattern: "hoops", stadium: "alvalade" }, // season guessed from the champions badge
  { club: "Athletic Club", country: "ES", year: 2023, type: "third", brand: "Castore", colors: [W, W, R], pattern: "plain", stadium: "sanmames", player: "Unai Gómez 30" },
  { club: "Ipswich Town", country: "ENG", year: 2026, type: "home", brand: "Umbro", colors: ["#1c4fb5", "#1c4fb5", W], pattern: "plain", stadium: "portman" }, // 2026/27 by the round collar; 2025/26 had a white V-neck
  { club: "Coventry City", country: "ENG", year: 2026, type: "home", brand: "hummel", colors: ["#6fb4e8", W, "#1b2340"], pattern: "stripes", stadium: "cbs" },
  { club: "Hull City", country: "ENG", year: 2026, type: "home", brand: "OXEN", colors: ["#f28c1a", K, W], pattern: "stripes", stadium: "mkm" },
  { club: "Joegoslavië", country: "YU", year: 1990, national: true, type: "retro", brand: "adidas", colors: ["#1f3f9c", "#1f3f9c", W], pattern: "plain", stadium: "marakana", player: "Stojković 10" },
  { club: "Albanië", country: "AL", year: 2026, national: true, type: "third", brand: "Macron", colors: [K, K, "#e03a2f"], pattern: "plain", stadium: "tirana" }, // 2026 by the tonal pattern; the 2025 one is plain
  { club: "CSKA Sofia", country: "BG", year: 2026, type: "keeper", brand: "Macron", colors: ["#d8e83a", "#d8e83a", R], pattern: "plain", stadium: "armia" },
  { club: "Lokomotiv Sofia", country: "BG", year: 2026, type: "away", brand: "Macron", colors: [W, K, R], pattern: "hband", stadium: "lokosofia" },
  { club: "Japan", country: "JP", year: 1998, national: true, type: "keeper", brand: "Asics", colors: ["#15172b", "#15172b", "#f08a1c"], pattern: "plain", stadium: "tokyo" },
  { club: "Nieuw-Zeeland", country: "NZ", year: 2026, national: true, type: "away", brand: "Puma", colors: [W, W, K], pattern: "plain", stadium: "sky", player: "Payne 2" }, // World Cup 2026; most sources call the white one the away shirt
  { club: "Sporting Clube da Praia", country: "CV", season: "?", type: "home", brand: "Millennium", colors: ["#1f6b3f", W, K], pattern: "hoops", stadium: "varzea" }, // season unknown
  { club: "Almirante Brown", country: "AR", year: 2026, season: "2026", type: "away", brand: "Retiel", colors: ["#23252e", "#23252e", "#e9b800"], pattern: "plain", stadium: "sarmiento" }, // sold as "Alternativa rayada 2026" (Barbetta Deportes)
  { club: "Deportivo Mandiyú", country: "AR", year: 2025, type: "home", brand: "Retiel", colors: ["#2f7a3a", W], pattern: "sleeves", stadium: "mandiyu" },
  // Overig: not football shirts
  { club: "Aston Martin F1", country: "ENG", year: 2023, season: "2023", type: "other", brand: "", colors: ["#1a7f86", "#1a7f86", W], pattern: "plain", player: "Alonso 14" },
  { club: "Williams Racing", country: "ENG", year: 2026, season: "2026", type: "other", brand: "New Era", colors: ["#14213d", "#14213d", "#2f6fd6"], pattern: "plain" },
  { club: "Guinness", country: "IE", type: "other", brand: "", colors: ["#f3efe6", "#f3efe6", K], pattern: "plain" },
  // Puma's football-style jersey for the 2024 Spanish Grand Prix, in the colours of the Spanish flag.
  { club: "Scuderia Ferrari", country: "IT", year: 2024, season: "2024", type: "special", brand: "Puma", colors: ["#d8222a", "#d8222a", "#f5b014"], pattern: "plain", player: "Sainz 55" },
].map((s, id) => ({ id, ...s }));

/** File name (without extension) of a shirt's picture in src/assets/shirts/, e.g. "inter-2025-home". */
export function shirtSlug(s) {
  const club = s.club.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return [club, s.year, s.type].filter(Boolean).join("-");
}

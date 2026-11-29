// Country -> [name, locale, [[city, lat, lon, timezone], ...]]
const C = {
  US: ['United States', 'en-US', [['New York', 40.7128, -74.006, 'America/New_York'], ['Los Angeles', 34.0522, -118.2437, 'America/Los_Angeles'], ['Chicago', 41.8781, -87.6298, 'America/Chicago'], ['Miami', 25.7617, -80.1918, 'America/New_York'], ['Seattle', 47.6062, -122.3321, 'America/Los_Angeles']]],
  CA: ['Canada', 'en-CA', [['Toronto', 43.6532, -79.3832, 'America/Toronto'], ['Vancouver', 49.2827, -123.1207, 'America/Vancouver'], ['Montreal', 45.5019, -73.5674, 'America/Toronto']]],
  MX: ['Mexico', 'es-MX', [['Mexico City', 19.4326, -99.1332, 'America/Mexico_City'], ['Guadalajara', 20.6597, -103.3496, 'America/Mexico_City']]],
  BR: ['Brazil', 'pt-BR', [['São Paulo', -23.5505, -46.6333, 'America/Sao_Paulo'], ['Rio de Janeiro', -22.9068, -43.1729, 'America/Sao_Paulo'], ['Salvador', -12.9777, -38.5016, 'America/Bahia']]],
  AR: ['Argentina', 'es-AR', [['Buenos Aires', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires'], ['Córdoba', -31.4201, -64.1888, 'America/Argentina/Cordoba']]],
  GB: ['United Kingdom', 'en-GB', [['London', 51.5074, -0.1278, 'Europe/London'], ['Manchester', 53.4808, -2.2426, 'Europe/London'], ['Edinburgh', 55.9533, -3.1883, 'Europe/London']]],
  IE: ['Ireland', 'en-IE', [['Dublin', 53.3498, -6.2603, 'Europe/Dublin'], ['Cork', 51.8985, -8.4756, 'Europe/Dublin']]],
  DE: ['Germany', 'de-DE', [['Berlin', 52.52, 13.405, 'Europe/Berlin'], ['Munich', 48.1351, 11.582, 'Europe/Berlin'], ['Hamburg', 53.5511, 9.9937, 'Europe/Berlin']]],
  FR: ['France', 'fr-FR', [['Paris', 48.8566, 2.3522, 'Europe/Paris'], ['Lyon', 45.764, 4.8357, 'Europe/Paris'], ['Marseille', 43.2965, 5.3698, 'Europe/Paris']]],
  ES: ['Spain', 'es-ES', [['Madrid', 40.4168, -3.7038, 'Europe/Madrid'], ['Barcelona', 41.3874, 2.1686, 'Europe/Madrid']]],
  IT: ['Italy', 'it-IT', [['Rome', 41.9028, 12.4964, 'Europe/Rome'], ['Milan', 45.4642, 9.19, 'Europe/Rome']]],
  NL: ['Netherlands', 'nl-NL', [['Amsterdam', 52.3676, 4.9041, 'Europe/Amsterdam'], ['Rotterdam', 51.9244, 4.4777, 'Europe/Amsterdam']]],
  SE: ['Sweden', 'sv-SE', [['Stockholm', 59.3293, 18.0686, 'Europe/Stockholm'], ['Gothenburg', 57.7089, 11.9746, 'Europe/Stockholm']]],
  PL: ['Poland', 'pl-PL', [['Warsaw', 52.2297, 21.0122, 'Europe/Warsaw'], ['Kraków', 50.0647, 19.945, 'Europe/Warsaw']]],
  TR: ['Turkey', 'tr-TR', [['Istanbul', 41.0082, 28.9784, 'Europe/Istanbul'], ['Ankara', 39.9334, 32.8597, 'Europe/Istanbul']]],
  AE: ['United Arab Emirates', 'ar-AE', [['Dubai', 25.2048, 55.2708, 'Asia/Dubai'], ['Abu Dhabi', 24.4539, 54.3773, 'Asia/Dubai']]],
  ZA: ['South Africa', 'en-ZA', [['Cape Town', -33.9249, 18.4241, 'Africa/Johannesburg'], ['Johannesburg', -26.2041, 28.0473, 'Africa/Johannesburg']]],
  NG: ['Nigeria', 'en-NG', [['Lagos', 6.5244, 3.3792, 'Africa/Lagos'], ['Abuja', 9.0765, 7.3986, 'Africa/Lagos']]],
  IN: ['India', 'en-IN', [['Mumbai', 19.076, 72.8777, 'Asia/Kolkata'], ['Delhi', 28.6139, 77.209, 'Asia/Kolkata'], ['Bengaluru', 12.9716, 77.5946, 'Asia/Kolkata'], ['Pune', 18.5204, 73.8567, 'Asia/Kolkata'], ['Chennai', 13.0827, 80.2707, 'Asia/Kolkata']]],
  SG: ['Singapore', 'en-SG', [['Singapore', 1.3521, 103.8198, 'Asia/Singapore']]],
  ID: ['Indonesia', 'id-ID', [['Jakarta', -6.2088, 106.8456, 'Asia/Jakarta'], ['Surabaya', -7.2575, 112.7521, 'Asia/Jakarta']]],
  PH: ['Philippines', 'en-PH', [['Manila', 14.5995, 120.9842, 'Asia/Manila'], ['Cebu', 10.3157, 123.8854, 'Asia/Manila']]],
  VN: ['Vietnam', 'vi-VN', [['Hanoi', 21.0278, 105.8342, 'Asia/Ho_Chi_Minh'], ['Ho Chi Minh City', 10.8231, 106.6297, 'Asia/Ho_Chi_Minh']]],
  JP: ['Japan', 'ja-JP', [['Tokyo', 35.6762, 139.6503, 'Asia/Tokyo'], ['Osaka', 34.6937, 135.5023, 'Asia/Tokyo'], ['Sapporo', 43.0618, 141.3545, 'Asia/Tokyo']]],
  KR: ['South Korea', 'ko-KR', [['Seoul', 37.5665, 126.978, 'Asia/Seoul'], ['Busan', 35.1796, 129.0756, 'Asia/Seoul']]],
  AU: ['Australia', 'en-AU', [['Sydney', -33.8688, 151.2093, 'Australia/Sydney'], ['Melbourne', -37.8136, 144.9631, 'Australia/Melbourne'], ['Perth', -31.9505, 115.8605, 'Australia/Perth']]],
  NZ: ['New Zealand', 'en-NZ', [['Auckland', -36.8509, 174.7645, 'Pacific/Auckland'], ['Wellington', -41.2865, 174.7762, 'Pacific/Auckland']]]
};
const any = a => a[Math.floor(Math.random() * a.length)];
const near = v => +(v + (Math.random() - .5) * .04).toFixed(5); // within about 2 km

// A random spot in a random city. Empty country means anywhere.
function randomPlace(cc) {
  if (!C[cc]) cc = any(Object.keys(C));
  const [city, lat, lon, tz] = any(C[cc][2]);
  return { cc, city, lat: near(lat), lon: near(lon), tz, lang: C[cc][1] };
}
const placeFrom = i => ({ cc: i.cc, city: i.city, lat: near(i.lat), lon: near(i.lon), tz: i.tz, lang: C[i.cc]?.[1] || 'en-US' });
const countries = () => Object.entries(C).map(([cc, [name]]) => ({ cc, name })).sort((a, b) => a.name.localeCompare(b.name));
module.exports = { randomPlace, placeFrom, countries, known: cc => Object.hasOwn(C, cc) };

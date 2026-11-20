// Google content is returned for the current search only; it is never saved locally.
const fields = 'places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.businessStatus,places.attributions';
export function safeGoogleUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['maps.google.com', 'www.google.com', 'maps.app.goo.gl'].includes(url.hostname) ? url.href : null;
  } catch { return null; }
}
export async function searchGooglePlaces(area, { key, fetchImpl = fetch, linkedIds = new Set() } = {}) {
  if (!key) return { status: 'not_configured', places: [] };
  if (typeof area !== 'string' || area.trim().length < 2 || area.length > 100) {
    return { status: 'invalid_area', places: [] };
  }
  try {
    const response = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields },
      body: JSON.stringify({ textQuery: `Crèches and preschools in ${area.trim()}, South Africa`, regionCode: 'ZA', languageCode: 'en', pageSize: 10 }),
      signal: AbortSignal.timeout(8000),
    });
    // Never send Google's error body (which may contain setup details) to visitors or logs.
    if (!response.ok) return { status: response.status === 429 ? 'busy' : 'unavailable', places: [] };
    const data = await response.json();
    if (data.places !== undefined && !Array.isArray(data.places)) return { status: 'unavailable', places: [] };
    const seen = new Set(linkedIds);
    const places = [];
    for (const p of data.places || []) {
      if (!p.id || seen.has(p.id) || p.businessStatus === 'CLOSED_PERMANENTLY' || !p.displayName?.text) continue;
      const mapsUrl = safeGoogleUrl(p.googleMapsUri);
      if (!mapsUrl) continue;
      seen.add(p.id);
      places.push({ id: p.id, name: p.displayName.text, address: p.formattedAddress || '', mapsUrl,
        temporarilyClosed: p.businessStatus === 'CLOSED_TEMPORARILY',
        attributions: (p.attributions || []).map(a => ({ name: String(a.provider || ''), url: safeProviderUrl(a.providerUri) })).filter(a => a.name) });
    }
    return { status: 'ready', places };
  } catch { return { status: 'unavailable', places: [] }; }
}
function safeProviderUrl(value) {
  try { const u = new URL(value); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
}

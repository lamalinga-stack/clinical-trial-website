// Restrict ClinicalTrials.gov searches to African locations at the API, rather than
// downloading unrelated recruiting studies and discarding them in the browser.
(() => {
  const API_HOST = 'clinicaltrials.gov';
  const CACHE_TTL_MS = 120_000;
  const AFRICAN_COUNTRIES = [
    'South Africa', 'Nigeria', 'Kenya', 'Uganda', 'Ethiopia', 'Ghana', 'Tanzania',
    'Cameroon', 'Senegal', 'Zambia', 'Zimbabwe', 'Mozambique', 'Rwanda', 'Malawi',
    'Egypt', 'Tunisia', 'Morocco', 'Angola', 'Botswana', 'Namibia', 'Benin',
    'Burundi', 'Cape Verde', 'Central African Republic', 'Chad', 'Comoros', 'Congo',
    'Democratic Republic of Congo', "Cote d'Ivoire", 'Djibouti', 'Equatorial Guinea',
    'Eritrea', 'Eswatini', 'Gabon', 'Gambia', 'Guinea', 'Guinea-Bissau', 'Lesotho',
    'Liberia', 'Libya', 'Madagascar', 'Mali', 'Mauritania', 'Mauritius', 'Niger',
    'Sao Tome and Principe', 'Seychelles', 'Sierra Leone', 'Somalia', 'South Sudan',
    'Sudan', 'Togo'
  ];
  const africanLocationQuery = AFRICAN_COUNTRIES.map(country => `"${country}"`).join(' OR ');
  const responseCache = new Map();
  const nativeFetch = window.fetch.bind(window);

  window.fetch = (resource, options = {}) => {
    const requestUrl = typeof resource === 'string' || resource instanceof URL
      ? new URL(resource.toString(), window.location.href)
      : new URL(resource.url);

    if (requestUrl.hostname !== API_HOST || !requestUrl.pathname.endsWith('/api/v2/studies')) {
      return nativeFetch(resource, options);
    }

    const params = requestUrl.searchParams;
    params.set('pageSize', '12');
    params.set('filter.overallStatus', 'RECRUITING');

    // Use the selected country, or search African country locations directly so
    // the first page isn't wasted on unrelated studies from other regions.
    const country = document.querySelector('#country-select')?.value?.trim();
    if (country) {
      params.set('query.locn', `"${country}"`);
      const term = params.get('query.term') || '';
      const escapedCountry = country.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const withoutCountry = term.replace(new RegExp(`\\s+AND\\s+${escapedCountry}$`, 'i'), '').trim();
      if (withoutCountry && withoutCountry !== '*') params.set('query.term', withoutCountry);
      else params.delete('query.term');
    } else {
      params.set('query.locn', africanLocationQuery);
      // ClinicalTrials.gov does not treat '*' as a match-all term. Omitting the
      // term lets the location and recruiting-status filters return matching studies.
      if (params.get('query.term') === '*') params.delete('query.term');
    }

    const url = requestUrl.toString();
    const signal = options.signal || (resource instanceof Request ? resource.signal : undefined);
    const cached = responseCache.get(url);
    if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS && !signal?.aborted) {
      return Promise.resolve(cached.response.clone());
    }

    return nativeFetch(url, options).then(response => {
      if (response.ok && !signal?.aborted) {
        responseCache.set(url, { savedAt: Date.now(), response: response.clone() });
        if (responseCache.size > 40) responseCache.delete(responseCache.keys().next().value);
      }
      return response;
    });
  };
})();

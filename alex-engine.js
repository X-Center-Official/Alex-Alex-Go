/* =========================================
   ALEX SEARCH ENGINE 1.3
   Motor independiente de búsqueda
   Wikipedia + Tavily
========================================= */

(function () {
  'use strict';

  const TAVILY_URL = 'https://api.tavily.com/search';

  const WIKIPEDIA_URL =
    'https://es.wikipedia.org/w/api.php';


  // PETICIONES HTTP CON TIEMPO LÍMITE

  async function fetchJSON(url, options = {}, timeout = 30000) {

    const controller = new AbortController();

    const timer = setTimeout(() => {
      controller.abort();
    }, timeout);

    try {

      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('El servidor devolvió una respuesta inválida.');
      }

      if (!response.ok) {

        const message =
          data?.detail?.error ||
          data?.detail ||
          data?.error ||
          `Error HTTP ${response.status}`;

        if (response.status === 429) {
          throw new Error(
            'Se alcanzó el límite temporal de búsquedas. Espera un poco e inténtalo de nuevo.'
          );
        }

        throw new Error(String(message));
      }

      return data;

    } catch (error) {

      if (error.name === 'AbortError') {
        throw new Error(
          'La búsqueda tardó demasiado. Comprueba tu conexión.'
        );
      }

      if (error instanceof TypeError) {
        throw new Error(
          'No se pudo conectar con el servicio de búsqueda. Comprueba tu conexión o la disponibilidad de la API.'
        );
      }

      throw error;

    } finally {
      clearTimeout(timer);
    }
  }


  // LIMPIAR TEXTO HTML DE WIKIPEDIA

  function cleanHTML(value = '') {

    const documentHTML = new DOMParser().parseFromString(
      String(value),
      'text/html'
    );

    return documentHTML.body.textContent.trim();
  }


  // VALIDAR ENLACES

  function validURL(value) {

    try {

      const url = new URL(value);

      return (
        url.protocol === 'https:' ||
        url.protocol === 'http:'
      );

    } catch {
      return false;
    }
  }


  // MOTOR TAVILY

  async function searchWeb(query) {

    const data = await fetchJSON(
      TAVILY_URL,
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          'X-Tavily-Access-Mode': 'keyless'
        },

        body: JSON.stringify({
          query: query,
          topic: 'general',
          search_depth: 'basic',
          max_results: 10,
          include_answer: false,
          include_raw_content: false
        })
      },
      30000
    );

    return (data.results || [])

      .map(item => {

        const url = item.url || '';

        return {
          title: item.title || url,
          url: url,
          displayUrl: url,
          snippet: item.content || ''
        };

      })

      .filter(item => validURL(item.url));
  }


  // MOTOR WIKIPEDIA

  async function searchWikipedia(query) {

    const params = new URLSearchParams({

      action: 'query',
      list: 'search',
      srsearch: query,
      format: 'json',
      origin: '*',
      srlimit: '15'

    });

    const data = await fetchJSON(
      WIKIPEDIA_URL + '?' + params.toString(),
      {},
      25000
    );

    return (data.query?.search || [])

      .map(item => {

        const title = item.title || '';

        return {

          title: title,

          url:
            'https://es.wikipedia.org/wiki/' +
            encodeURIComponent(title.replace(/ /g, '_')),

          displayUrl: 'es.wikipedia.org',

          snippet: cleanHTML(item.snippet || '')

        };

      })

      .filter(item => item.title && validURL(item.url));
  }


  // FUNCIÓN PÚBLICA DEL MOTOR

  async function search(query, mode = 'web') {

    const text = String(query || '').trim();

    if (!text) {
      throw new Error('Escribe algo para buscar.');
    }

    if (mode === 'web') {
      return searchWeb(text);
    }

    if (mode === 'wiki') {
      return searchWikipedia(text);
    }

    throw new Error('Motor de búsqueda desconocido.');
  }


  // API PÚBLICA

  window.AlexSearch = Object.freeze({

    version: '1.3',

    search: search,

    searchWeb: searchWeb,

    searchWikipedia: searchWikipedia

  });

})();
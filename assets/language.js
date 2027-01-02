(() => {
  const routes = {
    en: '',
    de: '/de',
    fr: '/fr',
    es: '/es',
    it: '/it',
    'pt-BR': '/pt-br',
    'pt-PT': '/pt-pt',
  };
  const aliases = {
    en: 'en',
    de: 'de',
    fr: 'fr',
    es: 'es',
    it: 'it',
    pt: 'pt-PT',
    'pt-br': 'pt-BR',
    'pt-pt': 'pt-PT',
  };
  const enabledLanguages = ['en', 'de', 'fr', 'it', 'pt-BR', 'pt-PT'];
  const preferenceKey = 'route-companion-language';
  const parameterNames = ['lang', 'language', 'locale'];
  const guidesPath = '/guides/';
  const whatsNewPath = '/whats-new/';
  // Stamped by `npm run website:guides` (scripts/stamp-language-guides.mjs)
  // from the pages that actually exist under every locale's guides/ and
  // whats-new/ - a page that ships English-first, like guides/suunto.html, is
  // never listed here until a translation lands for it.
  /* localized-guides:start */
  const localizedGuideFiles = new Set([
    'cycling-fueling.html',
    'cycling-tyre-pressure.html',
    'cycling-weather-clothing.html',
    'route-stops.html',
    'running-weather-clothing.html',
  ]);
  const localizedWhatsNewFiles = new Set([
    '3-3.html',
    '3-4.html',
    '3-5.html',
  ]);
  /* localized-guides:end */
  const localizedPaths = new Set([
    '/',
    '/live/',
    '/live/index.html',
    '/tools/',
    '/tools/fueling.html',
    '/tools/route-weather.html',
    '/tools/tyre-pressure.html',
    '/tools/tyre-pressure/road.html',
    '/tools/tyre-pressure/gravel.html',
    '/tools/tyre-pressure/mtb.html',
    guidesPath,
    ...[...localizedGuideFiles].map((name) => `${guidesPath}${name}`),
    whatsNewPath,
    ...[...localizedWhatsNewFiles].map((name) => `${whatsNewPath}${name}`),
  ]);
  const selectorLabels = {
    en: 'Website language',
    de: 'Sprache der Website',
    fr: 'Langue du site',
    es: 'Idioma del sitio web',
    it: 'Lingua del sito',
    'pt-BR': 'Idioma do site',
    'pt-PT': 'Idioma do site',
  };
  const languageNames = {
    en: 'English',
    de: 'Deutsch',
    fr: 'Français',
    es: 'Español',
    it: 'Italiano',
    'pt-BR': 'Português (Brasil)',
    'pt-PT': 'Português (Portugal)',
  };
  const enabledLanguageNames = Object.fromEntries(
    enabledLanguages.map((language) => [language, languageNames[language]]),
  );

  const normalize = (value) => {
    const locale =
      aliases[
        String(value || '')
          .trim()
          .replace('_', '-')
          .toLowerCase()
      ] || null;
    return enabledLanguages.includes(locale) ? locale : null;
  };

  const browserLanguage = () => {
    for (const value of navigator.languages || [navigator.language]) {
      const exact = normalize(value);
      if (exact) return exact;
      const base = normalize(String(value || '').split('-')[0]);
      if (base) return base;
    }
    return 'en';
  };

  const pathParts = () => location.pathname.split('/').filter(Boolean);
  const pathLanguage = () => normalize(pathParts()[0]) || 'en';
  const contentPath = () => {
    const parts = pathParts();
    if (normalize(parts[0])) parts.shift();
    const path = `/${parts.join('/')}`;
    return location.pathname.endsWith('/') ? `${path}/`.replace('//', '/') : path || '/';
  };

  const readPreference = () => {
    try {
      return localStorage.getItem(preferenceKey);
    } catch {
      return null;
    }
  };

  const savePreference = (value) => {
    try {
      localStorage.setItem(preferenceKey, value);
    } catch {
      // Browsing still works when storage is unavailable.
    }
  };

  // A guide only exists in English for languages other than English's own
  // superset of guides, so switching away from English can send the reader
  // to a path that is not there (#1954). Fall back to that language's guides
  // index instead - still useful, never a 404.
  const resolvedPath = (language, path) => {
    if (language === 'en') return path;
    const section = [
      [guidesPath, localizedGuideFiles],
      [whatsNewPath, localizedWhatsNewFiles],
    ].find(([prefix]) => path.startsWith(prefix));
    if (!section) return path;
    const [prefix, files] = section;
    const page = path.slice(prefix.length);
    return !page || files.has(page) ? path : prefix;
  };

  const destination = (language, params = new URLSearchParams(location.search)) => {
    parameterNames.forEach((name) => params.delete(name));
    const query = params.toString();
    const path = resolvedPath(language, contentPath());
    const localizedPath = `${routes[language]}${path}` || '/';
    return `${localizedPath}${query ? `?${query}` : ''}${location.hash}`;
  };

  const translateTool = async (language) => {
    const root = document.getElementById('tool-root') || document.getElementById('live-root');
    if (!root || language === 'en') return;

    const response = await fetch(`/assets/i18n/tools-${language}.json`, { cache: 'no-cache' });
    if (!response.ok) return;
    const catalog = await response.json();
    // A message inside a longer text, as a whole word: "Press" is not in "Pressure".
    // No lookbehind: Safari before 16.4 cannot read it. The character before a
    // match is checked in the replacement instead.
    const startsWithWord = /^[\p{L}\p{N}]/u;
    const endsWithWord = /[\p{L}\p{N}]$/u;
    const wholeWords = (source) => {
      const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const after = endsWithWord.test(source) ? '(?![\\p{L}\\p{N}])' : '';
      return new RegExp(`${escaped}${after}`, 'gu');
    };
    const fragments = Object.entries(catalog)
      .filter(([source, translation]) => source !== translation && source.length >= 4)
      .sort(([left], [right]) => right.length - left.length)
      .map(([source, translation]) => ({ source, translation, pattern: null }));

    // The clothing line is put together from phrases ("Cool at the start, warms
    // up later; gusty"). translateToolMessage in website-tools/src/lib/toolCatalog.ts
    // does the same on a shared plan. Null when a phrase is not in the catalog.
    const phrase = (text) => {
      if (catalog[text]) return catalog[text];
      const [, temperature, change] = /^(.+?) at the start, (.+)$/.exec(text) || [];
      const template = change && catalog[`{temperature} at the start, ${change}`];
      return template && catalog[temperature]
        ? template.replace('{temperature}', catalog[temperature])
        : null;
    };
    const clothingLine = (text) => {
      const clauses = text.split('; ').map((clause) => {
        const whole = phrase(clause);
        if (whole) return whole;
        const parts = clause.split(/, | and /).map(phrase);
        if (parts.length < 2 || !catalog.and || parts.includes(null)) return null;
        const last = parts.pop();
        return `${parts.join(', ')} ${catalog.and} ${last}`;
      });
      return clauses.includes(null) ? null : clauses.join('; ');
    };

    const translatedText = (value) => {
      const whitespace = value.match(/^(\s*)(.*?)(\s*)$/s);
      const text = whitespace[2];
      if (!text) return value;
      let translated = catalog[text] || clothingLine(text);
      if (!translated) {
        translated = text;
        fragments.forEach((fragment) => {
          if (!translated.includes(fragment.source)) return;
          fragment.pattern = fragment.pattern || wholeWords(fragment.source);
          translated = translated.replace(fragment.pattern, (match, offset, whole) =>
            startsWithWord.test(match) && endsWithWord.test(whole.slice(0, offset))
              ? match
              : fragment.translation,
          );
        });
      }
      return `${whitespace[1]}${translated}${whitespace[3]}`;
    };

    // What this script last wrote, per node. The observer reports our own writes
    // too, and "Temp" is still inside "Temperatura": translating that again
    // never ends.
    const written = new WeakMap();
    const translateOnce = (node, slot, value) => {
      const own = written.get(node) || {};
      if (own[slot] === value) return value;
      own[slot] = translatedText(value);
      written.set(node, own);
      return own[slot];
    };

    const translateNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const translated = translateOnce(node, 'text', node.nodeValue || '');
        if (translated !== node.nodeValue) node.nodeValue = translated;
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      ['aria-label', 'placeholder', 'title'].forEach((attribute) => {
        const value = node.getAttribute(attribute);
        if (!value) return;
        const translated = translateOnce(node, attribute, value);
        if (translated !== value) node.setAttribute(attribute, translated);
      });
      node.childNodes.forEach(translateNode);
    };

    translateNode(root);
    new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'characterData') translateNode(mutation.target);
        mutation.addedNodes.forEach(translateNode);
      });
    }).observe(root, { childList: true, characterData: true, subtree: true });
  };

  const params = new URLSearchParams(location.search);
  const parameterName = parameterNames.find((name) => params.has(name));
  const currentLanguage = pathLanguage();

  if (parameterName) {
    const value = params.get(parameterName);
    const automatic = String(value || '').toLowerCase() === 'auto';
    const targetLanguage = automatic ? browserLanguage() : normalize(value);
    if (targetLanguage) {
      savePreference(automatic ? 'auto' : targetLanguage);
      location.replace(destination(targetLanguage, params));
      return;
    }
  }

  if (currentLanguage === 'en' && localizedPaths.has(contentPath())) {
    const saved = readPreference();
    const targetLanguage = saved && saved !== 'auto' ? normalize(saved) : browserLanguage();
    if (!saved) savePreference('auto');
    if (targetLanguage && targetLanguage !== 'en') {
      location.replace(destination(targetLanguage));
      return;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const footer = document.querySelector('.footer');
    if (!footer) return;

    const footerLinks = footer.querySelector('.footer-links') || footer;
    const separator = document.createElement('span');
    separator.className = 'dot language-switcher-separator';
    separator.setAttribute('aria-hidden', 'true');
    separator.textContent = '·';

    const switcher = document.createElement('span');
    switcher.className = 'language-switcher';
    switcher.innerHTML = `
      <button class="language-switcher-trigger" type="button" aria-expanded="false"
        aria-haspopup="menu" aria-controls="website-language-menu"
        aria-label="${selectorLabels[currentLanguage]}">
        <svg class="language-switcher-icon" aria-hidden="true" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9"></circle>
          <path d="M3 12h18M12 3c3 3.4 3 14.6 0 18M12 3c-3 3.4-3 14.6 0 18"></path>
        </svg>
        <span>${languageNames[currentLanguage]}</span>
      </button>
      <span class="language-switcher-menu" id="website-language-menu" role="menu" data-open="false">
        ${Object.entries(enabledLanguageNames)
          .map(
            ([language, name]) => `
              <button class="language-switcher-option" type="button" role="menuitem"
                data-language="${language}" aria-current="${language === currentLanguage}">
                <span>${name}</span><span class="language-switcher-check" aria-hidden="true">${language === currentLanguage ? '✓' : ''}</span>
              </button>`,
          )
          .join('')}
      </span>`;
    footerLinks.append(separator, switcher);

    const trigger = switcher.querySelector('.language-switcher-trigger');
    const menu = switcher.querySelector('.language-switcher-menu');
    const options = [...switcher.querySelectorAll('.language-switcher-option')];
    const setOpen = (open) => {
      trigger.setAttribute('aria-expanded', String(open));
      menu.dataset.open = String(open);
      if (open) options.find((option) => option.getAttribute('aria-current') === 'true')?.focus();
    };

    trigger.addEventListener('click', () => {
      setOpen(trigger.getAttribute('aria-expanded') !== 'true');
    });
    options.forEach((option) =>
      option.addEventListener('click', () => {
        const targetLanguage = option.dataset.language;
        savePreference(targetLanguage);
        location.assign(destination(targetLanguage));
      }),
    );
    document.addEventListener('click', (event) => {
      if (!switcher.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        trigger.focus();
      }
    });

    translateTool(currentLanguage).catch(() => {
      // The calculators remain usable in English if the optional catalog fails to load.
    });
  });
})();

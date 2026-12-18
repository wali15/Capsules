(() => {
  const LIMIT_PATTERNS = [
    /you(?:'ve| have)\s+reached\s+(?:your|the)\s+(?:usage|message|chat|gpt-4|plus|pro|free|grok)?\s*limit/,
    /(?:usage|message|rate)\s+limit\s+(?:reached|exceeded)/,
    /limit\s+will\s+reset/,
    /out\s+of\s+free\s+messages/,
    /reached\s+the\s+maximum\s+(?:length|number\s+of\s+messages)/,
    /upgrade\s+to\s+(?:pro|plus|supergrok).*(?:limit|continue|more\s+messages)/,
    /try\s+again\s+(?:later|in\s+\d+)/,
  ];

  function detectQuotaLimitInText(text, extraPatterns = []) {
    const normalized = String(text || "").slice(-6000).toLowerCase();
    if (!normalized) return false;
    return [...LIMIT_PATTERNS, ...extraPatterns].some((re) => re.test(normalized));
  }

  globalThis.CapsuleLimitDetector = {
    LIMIT_PATTERNS,
    detectQuotaLimitInText,
  };
})();

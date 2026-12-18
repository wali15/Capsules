(() => {
  function detectProviderAdapter(host, path = "") {
    const adapters = Object.values(globalThis.CapsuleAdapters || {});
    return adapters.find((adapter) => adapter.matches(host, path)) || null;
  }

  globalThis.CapsuleAdapterRegistry = {
    detectProviderAdapter,
  };
})();

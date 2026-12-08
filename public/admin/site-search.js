function searchSiteEntries(entries, locale, query) {
  const term = query?.trim().toLowerCase();
  if (!term) return entries;

  return entries.filter((entry) => {
    const { title, id, url, category, description } = entry.locales[locale].content;
    return [title, id, url, category, description].some((field) =>
      field?.toLowerCase().includes(term),
    );
  });
}

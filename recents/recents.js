(() => {
  "use strict";
  const opener = document.querySelector('[data-open="recents"]');
  const sections = document.getElementById("recents-sections");
  const status = document.getElementById("recents-status");
  const retry = document.getElementById("recents-retry");
  let loaded = false;
  let loading = false;

  function safeLink(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  function render(data) {
    if (!Array.isArray(data) || !data.length) throw new Error("Invalid favorites");
    for (const section of data) {
      if (!section || typeof section.title !== "string" || !section.title.trim() || !Array.isArray(section.items)) {
        throw new Error("Invalid section");
      }
      for (const item of section.items) {
        if (!item || typeof item.title !== "string" || !item.title.trim() ||
          ["detail", "note", "url"].some(key => item[key] !== undefined && typeof item[key] !== "string")) {
          throw new Error("Invalid favorite");
        }
      }
    }
    const fragment = document.createDocumentFragment();
    data.forEach((section, index) => {
      const group = document.createElement("section");
      group.className = "recents-section";
      const heading = document.createElement("h3");
      heading.id = "recents-section-" + index;
      heading.textContent = section.title;
      group.setAttribute("aria-labelledby", heading.id);
      group.append(heading);
      if (!section.items.length) {
        const empty = document.createElement("p");
        empty.className = "recents-empty";
        empty.textContent = "Picks coming soon.";
        group.append(empty);
      } else {
        const list = document.createElement("ul");
        list.className = "recents-list";
        section.items.forEach(item => {
          const row = document.createElement("li");
          row.className = "recents-item";
          const url = safeLink(item.url);
          const title = document.createElement(url ? "a" : "span");
          title.className = "recents-title";
          title.textContent = item.title;
          if (url) {
            title.href = url;
            title.target = "_blank";
            title.rel = "noopener noreferrer";
          }
          row.append(title);
          for (const key of ["detail", "note"]) {
            if (!item[key]?.trim()) continue;
            const text = document.createElement("p");
            text.className = "recents-" + key;
            text.textContent = item[key];
            row.append(text);
          }
          list.append(row);
        });
        group.append(list);
      }
      fragment.append(group);
    });
    sections.replaceChildren(fragment);
  }

  async function loadRecents() {
    if (loaded || loading) return;
    loading = true;
    status.hidden = false;
    status.textContent = "Loading favorites…";
    retry.hidden = true;
    try {
      const response = await fetch("recents/recents.json", { cache: "no-cache" });
      if (!response.ok) throw new Error("Favorites unavailable");
      render(await response.json());
      loaded = true;
      status.hidden = true;
    } catch {
      status.textContent = "My recents couldn't load. Please try again.";
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  opener.addEventListener("click", loadRecents);
  retry.addEventListener("click", loadRecents);
})();

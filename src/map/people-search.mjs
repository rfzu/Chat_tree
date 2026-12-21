export function mountPeopleSearch(people, ownerRow, onSelect) {
  const search = document.getElementById("people-search");
  const results = document.getElementById("search-results");
  function closeSearch() {
    results.hidden = true;
    search.setAttribute("aria-expanded", "false");
  }
  function searchPeople() {
    const query = search.value.trim().toLocaleLowerCase("ru");
    results.replaceChildren();
    if (!query) { closeSearch(); return; }
    const matches = people.filter(function (person) {
      return [person.name].concat(person.aliases || []).join(" ").toLocaleLowerCase("ru").includes(query);
    });
    matches.slice(0, 8).forEach(function (person) {
      const button = ownerRow(person);
      button.addEventListener("click", function () {
        onSelect(person.id);
        search.value = person.name;
        closeSearch();
        document.querySelector("#card [data-close]").focus();
      });
      results.appendChild(button);
    });
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Никого не нашли. Попробуйте имя или псевдоним.';
      results.append(empty);
    }
    results.hidden = false;
    search.setAttribute("aria-expanded", "true");
  }
  search.addEventListener("input", searchPeople);
  search.addEventListener("click", searchPeople);
  search.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown") {
      if (results.hidden) searchPeople();
      const first = results.querySelector("button");
      if (first) { event.preventDefault(); first.focus(); }
    }
    if (!results.hidden && event.key === "Enter") {
      const match = results.querySelector("button");
      if (match) { event.preventDefault(); match.click(); }
    }
  });
  results.addEventListener("keydown", function (event) {
    const buttons = Array.from(results.querySelectorAll("button"));
    const index = buttons.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = index + (event.key === "ArrowDown" ? 1 : -1);
      if (next < 0) search.focus();
      else buttons[Math.min(next, buttons.length - 1)].focus();
    }
  });
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".people-search")) closeSearch();
  });
  search.parentElement.addEventListener('focusout', event => {
    if (event.relatedTarget && !search.parentElement.contains(event.relatedTarget)) closeSearch();
  });
  return { search, results, closeSearch };
}
